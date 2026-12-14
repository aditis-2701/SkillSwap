export const ARTWORK_PATHS: Record<string, string> = {
  hero: '/src/assets/images/hero_skillswap_studio_1797238748275.jpg',
  programming: '/src/assets/images/cat_programming_rig_1797238747676.jpg',
  design: '/src/assets/images/cat_design_atelier_1797238747567.jpg',
  music: '/src/assets/images/cat_music_studio_1797238747799.jpg',
  academics: '/src/assets/images/cat_academics_lab_1797238749449.jpg',
  languages: '/src/assets/images/cat_academics_lab_1797238749449.jpg',
  business: '/src/assets/images/cat_business_craft_1797238747909.jpg',
};

export function getOfferArtwork(artworkKey?: string, category?: string): string {
  if (artworkKey && ARTWORK_PATHS[artworkKey]) {
    return ARTWORK_PATHS[artworkKey];
  }
  const cat = (category || '').toLowerCase();
  if (ARTWORK_PATHS[cat]) return ARTWORK_PATHS[cat];
  return ARTWORK_PATHS.programming;
}
