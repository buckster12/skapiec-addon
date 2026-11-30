import { defineConfig } from 'wxt';

// https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // Firefox domyślnie budowany jest w MV2 — wymuszamy MV3 dla obu przeglądarek.
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: 'Skąpiec Plus',
    description:
      'Ulubione, automatyczny e-mail w alertach cenowych, moje alerty, zapisane wyszukiwania i ostatnio oglądane dla skapiec.pl.',
    permissions: ['storage'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          // Stałe ID — wymagane przez storage.sync i do zachowania danych między instalacjami.
          id: 'skapiec-plus@buckster12.github.io',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
        gecko_android: { strict_min_version: '142.0' },
      },
    }),
  }),
});
