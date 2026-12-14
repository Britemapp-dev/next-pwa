export default function manifest() {
  return {
    id: '/',
    name: 'Britemapp',
    short_name: 'Britemapp',
    description: 'Bamboo field survey inventory.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f6f2',
    theme_color: '#163d32',
    icons: [192, 512].map((size) => ({
      src: '/icon-' + size + '.png',
      sizes: size + 'x' + size,
      type: 'image/png',
    })),
  }
}
