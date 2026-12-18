import {
  Bell,
  BellOff,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Flag,
  Flame,
  History,
  Home,
  ImageIcon,
  Info,
  Key,
  Leaf,
  LogOut,
  Mail,
  MessageSquare,
  Minus,
  Moon,
  Pencil,
  Pill,
  Plus,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { color as palette } from "../../theme/tokens";

const REGISTRY = {
  Bell,
  BellOff,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Flag,
  Flame,
  History,
  Home,
  // "Image" collides with RN's <Image>, so lucide's aliased export is used.
  Image: ImageIcon,
  Info,
  Key,
  Leaf,
  LogOut,
  Mail,
  MessageSquare,
  Minus,
  Moon,
  Pencil,
  Pill,
  Plus,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof REGISTRY;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export function Icon({ name, size = 22, color = palette.ink, strokeWidth = 2 }: Props) {
  const Cmp = REGISTRY[name];
  if (!Cmp) return null;
  return <Cmp size={size} color={color} strokeWidth={strokeWidth} />;
}
