import React from 'react';
import {
  Briefcase,
  Laptop,
  Code,
  Wallet,
  TrendingUp,
  Sparkles,
  Building2,
  Gift,
} from 'lucide-react';

const ICON_MAP = {
  Briefcase,
  Laptop,
  Code,
  Wallet,
  TrendingUp,
  Sparkles,
  Building2,
  Gift,
};

export function SourceIcon({ name, size = 18, color }) {
  const IconComponent = ICON_MAP[name] || Briefcase;
  return <IconComponent size={size} color={color} />;
}
