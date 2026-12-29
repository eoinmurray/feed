const publications: Record<string, string> = {
  'nytimes.com': 'The New York Times',
  'ft.com': 'Financial Times',
  'foreignaffairs.com': 'Foreign Affairs',
  'thetransmitter.org': 'The Transmitter',
  'blogs.worldbank.org': 'World Bank Blogs',
  'isps.yale.edu': 'Yale ISPS',
  'berggruen.org': 'Berggruen Institute',
  'inroadsjournal.ca': 'Inroads',
};

// Match journal-specific DOI stems only. A registrant can publish many journals.
const journals: Record<string, string> = {
  '10.1371/journal.pcbi.': 'PLOS Computational Biology',
  '10.1140/epjs/': 'European Physical Journal Special Topics',
  '10.1523/jneurosci.': 'Journal of Neuroscience',
  '10.1016/j.celrep.': 'Cell Reports',
  '10.1038/s41598-': 'Scientific Reports',
  '10.3389/fncir.': 'Frontiers in Neural Circuits',
  '10.1016/j.pneurobio.': 'Progress in Neurobiology',
  '10.1111/ajps.': 'American Journal of Political Science',
  '10.1257/jep.': 'Journal of Economic Perspectives',
  '10.1017/s00030554': 'American Political Science Review',
  '10.1093/qje/': 'Quarterly Journal of Economics',
};

export function sourceName(url: string) {
  const { hostname, pathname } = new URL(url);
  const domain = hostname.replace(/^www\./, '');
  if (domain !== 'doi.org') return publications[domain] ?? domain;
  const doi = pathname.slice(1).toLowerCase();
  return Object.entries(journals).find(([stem]) => doi.startsWith(stem))?.[1] ?? domain;
}
