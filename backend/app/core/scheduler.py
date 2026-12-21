import logging
from app.core.config import settings
from app.core.database import SessionLocal
from app.services.delay_service import check_and_notify_delay_transitions
from app.services.notification_dispatcher import run_daily_project_lifecycle_scheduler

logger = logging.getLogger(__name__)

try:
    from apscheduler.schedulers.background import BackgroundScheduler
    from apscheduler.triggers.cron import CronTrigger
    from apscheduler.triggers.interval import IntervalTrigger
    scheduler = BackgroundScheduler()
    HAS_APSCHEDULER = True
except ImportError:
    scheduler = None
    HAS_APSCHEDULER = False
    logger.warning("[APScheduler] apscheduler belum terpasang. Scheduler background dinonaktifkan.")

def scheduled_lifecycle_job():
    """Tugas harian otomatis: memindahkan proyek H-14 planned -> scheduled dan kirim notifikasi."""
    logger.info("[APScheduler] Menjalankan pengecekan transisi lifecycle proyek H-14 harian...")
    db = SessionLocal()
    try:
        res = run_daily_project_lifecycle_scheduler(db)
        logger.info(f"[APScheduler] Hasil eksekusi lifecycle scheduler: {res}")
    except Exception as e:
        logger.error(f"[APScheduler] Gagal menjalankan lifecycle scheduler: {e}")
    finally:
        db.close()

def scheduled_delay_transition_job():
    """Tugas periodik otomatis: deteksi transisi status keterlambatan proyek (aman dari notifikasi ganda via DB state)."""
    logger.info("[APScheduler] Menjalankan pengecekan transisi status keterlambatan proyek...")
    db = SessionLocal()
    try:
        delay_res = check_and_notify_delay_transitions(db)
        logger.info(f"[APScheduler] Hasil pengecekan keterlambatan: {delay_res}")
    except Exception as e:
        logger.error(f"[APScheduler] Gagal menjalankan pengecekan keterlambatan: {e}")
    finally:
        db.close()

def start_scheduler():
    """Memulai scheduler otomatis di latar belakang saat aplikasi boot."""
    if not HAS_APSCHEDULER or not scheduler:
        return
    if not scheduler.get_job("daily_project_lifecycle_job"):
        scheduler.add_job(
            scheduled_lifecycle_job,
            CronTrigger(hour=0, minute=1, timezone=settings.APP_TIMEZONE),
            id="daily_project_lifecycle_job",
            name="Daily Project Early-Warning Lifecycle Check",
            coalesce=True,
            max_instances=1,
            replace_existing=True
        )
    if not scheduler.get_job("periodic_delay_transition_job"):
        scheduler.add_job(
            scheduled_delay_transition_job,
            IntervalTrigger(hours=settings.DELAY_CHECK_INTERVAL_HOURS, timezone=settings.APP_TIMEZONE),
            id="periodic_delay_transition_job",
            name="Periodic Project Delay Transition Check",
            coalesce=True,
            max_instances=1,
            replace_existing=True
        )
    if not scheduler.running:
        scheduler.start()
        logger.info(
            "[APScheduler] Background Scheduler aktif (Lifecycle harian 00:01 %s; Delay check tiap %s jam).",
            settings.APP_TIMEZONE,
            settings.DELAY_CHECK_INTERVAL_HOURS,
        )

def stop_scheduler():
    """Mematikan scheduler secara aman saat aplikasi shutdown."""
    if not HAS_APSCHEDULER or not scheduler:
        return
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("[APScheduler] Background Scheduler dinonaktifkan.")
