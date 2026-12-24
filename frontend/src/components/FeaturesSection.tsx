import React from 'react';
import { Map, BarChart2, MessageSquare, Sparkles, Bell, Code2 } from 'lucide-react';
import type { FeatureItem } from '../types';

interface FeaturesSectionProps {
  features: FeatureItem[];
  onOpenFeature?: (featureId: string) => void;
}

export const FeaturesSection: React.FC<FeaturesSectionProps> = ({ features, onOpenFeature }) => {
  const getIcon = (type: FeatureItem['iconType']) => {
    switch (type) {
      case 'map':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#EBF4FB] flex items-center justify-center mb-4 shrink-0 text-[#184C78]">
            <Map className="w-5 h-5" />
          </div>
        );
      case 'progress':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#DFF5E4] flex items-center justify-center mb-4 shrink-0 text-[#176B39]">
            <BarChart2 className="w-5 h-5" />
          </div>
        );
      case 'report':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#FFEFCC] flex items-center justify-center mb-4 shrink-0 text-[#8A5300]">
            <MessageSquare className="w-5 h-5" />
          </div>
        );
      case 'ai':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#EBF4FB] flex items-center justify-center mb-4 shrink-0 text-[#184C78]">
            <Sparkles className="w-5 h-5" />
          </div>
        );
      case 'notif':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#EEF2F8] flex items-center justify-center mb-4 shrink-0 text-[#0B1220]">
            <Bell className="w-5 h-5" />
          </div>
        );
      case 'open':
        return (
          <div className="w-11 h-11 rounded-2xl bg-[#DFF5E4] flex items-center justify-center mb-4 shrink-0 text-[#176B39]">
            <Code2 className="w-5 h-5" />
          </div>
        );
    }
  };

  return (
    <section id="features" className="max-w-[1180px] mx-auto px-4 sm:px-8 py-10 sm:py-16 lg:py-20">
      <div className="max-w-[540px] mb-7 sm:mb-10 lg:mb-12">
        <h2 className="font-heading text-[22px] sm:text-3xl font-extrabold text-[#0B1220] tracking-[-0.02em] leading-[1.22] mb-2.5 sm:mb-3">
          Semua yang perlu warga tahu, dalam satu platform
        </h2>
        <p className="text-sm sm:text-[15px] text-[#525C6D] leading-[1.6]">
          Dari lokasi hingga dokumen lapangan, CivicTrack menampilkan informasi proyek publik secara lengkap dan mudah dipahami.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {features.map((feat) => (
          <div
            key={feat.id}
            onClick={() => onOpenFeature && onOpenFeature(feat.id)}
            className="bg-white border border-[rgba(11,18,32,0.08)] rounded-2xl sm:rounded-[20px] p-4 sm:p-6 hover:border-[#184C78]/40 transition-colors cursor-pointer group"
          >
            {getIcon(feat.iconType)}
            <h3 className="font-heading text-[15px] sm:text-[16px] font-extrabold text-[#0B1220] mb-1.5 sm:mb-2 group-hover:text-[#184C78] transition-colors">
              {feat.title}
            </h3>
            <p className="text-[13.5px] sm:text-[14px] text-[#525C6D] leading-[1.6]">
              {feat.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
