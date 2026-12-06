export interface SectorOption {
  value: string;
  label: string;
}

export const SECTORS: SectorOption[] = [
  { value: 'fintech', label: 'Fintech' },
  { value: 'agritech', label: 'Agritech' },
  { value: 'healthtech', label: 'Healthtech' },
  { value: 'edtech', label: 'Edtech' },
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'logistics', label: 'Logistics and supply chain' },
  { value: 'saas', label: 'B2B SaaS' },
  { value: 'climate', label: 'Climate and energy' },
  { value: 'proptech', label: 'Proptech' },
  { value: 'foodtech', label: 'Foodtech' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'gaming', label: 'Gaming and media' },
  { value: 'aiml', label: 'AI and data' },
  { value: 'other', label: 'Other' },
];

export const PROFILE_SECTOR_OPTIONS: SectorOption[] = [
  { value: '', label: 'Select a sector' },
  ...SECTORS,
];

export const FILTER_SECTOR_OPTIONS: SectorOption[] = [
  { value: 'All', label: 'All sectors' },
  ...SECTORS,
];

export function getSectorLabel(value: string | null | undefined): string {
  if (!value) return '';
  const match = SECTORS.find(
    (s) => s.value.toLowerCase() === value.trim().toLowerCase() || s.label.toLowerCase() === value.trim().toLowerCase()
  );
  return match ? match.label : value;
}
