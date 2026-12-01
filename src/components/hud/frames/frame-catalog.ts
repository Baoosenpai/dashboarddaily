import type { CustomFramePlacement, HudFrameId } from '@/lib/schemas/dashboard';

export interface HudFrameOption {
  id: HudFrameId;
  label: string;
  category: 'none' | 'cat' | 'vector' | 'custom';
}

export const HUD_FRAME_OPTIONS: readonly HudFrameOption[] = [
  { id: 'none', label: 'Không khung', category: 'none' },
  { id: 'cat-bsh', label: 'Mèo Anh', category: 'cat' },
  { id: 'cat-tabby', label: 'Mèo Ta', category: 'cat' },
  { id: 'cat-duo', label: '2 Bé Mèo', category: 'cat' },
  { id: 'meo-8-be', label: '8 Bé Mèo', category: 'cat' },
  { id: 'onepiece', label: 'One Piece', category: 'cat' },
  { id: 'spiderman', label: 'Spider-Man', category: 'cat' },
  { id: 'silver-rose', label: 'Hoa hồng bạc', category: 'vector' },
  { id: 'cyber-hud', label: 'Cyber HUD', category: 'vector' },
  { id: 'sakura-dusk', label: 'Anh đào', category: 'vector' },
  { id: 'custom', label: 'Khung riêng', category: 'custom' },
];

export const CUSTOM_FRAME_PLACEMENTS: ReadonlyArray<{
  id: CustomFramePlacement;
  label: string;
}> = [
  { id: 'topOverlay', label: 'Mép trên' },
  { id: 'bottomOverlay', label: 'Mép dưới' },
  { id: 'fullOverlay', label: 'Nguyên khung' },
];
