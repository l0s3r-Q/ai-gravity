import {
  Compass,
  Megaphone,
  Cpu,
  Handshake,
  Sparkles,
  Image,
  Terminal,
  Zap,
  Gift,
  Palette,
  Rocket,
  Globe2,
  Code2,
  BrainCircuit,
  Layers,
  ShieldCheck,
} from 'lucide-react';

const SERVICE_ICONS = {
  compass: Compass,
  megaphone: Megaphone,
  cpu: Cpu,
  handshake: Handshake,
  sparkles: Sparkles,
  rocket: Rocket,
  globe: Globe2,
  code: Code2,
  brain: BrainCircuit,
  layers: Layers,
  shield: ShieldCheck,
};

const BENEFIT_ICONS = {
  cpu: Cpu,
  zap: Zap,
  image: Image,
  terminal: Terminal,
  compass: Compass,
  gift: Gift,
  palette: Palette,
  sparkles: Sparkles,
};

export function ServiceIcon({ name, size = 20 }) {
  const Icon = SERVICE_ICONS[name] || Sparkles;
  return <Icon size={size} />;
}

export function BenefitIcon({ name, size = 20 }) {
  const Icon = BENEFIT_ICONS[name] || Gift;
  return <Icon size={size} />;
}
