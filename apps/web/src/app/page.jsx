'use client';

import { useEffect, useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function HomePage() {
  const [health, setHealth] = useState('proveravam...');
  const [url, setUrl] = useState('');
  const [crawls, setCrawls] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function loadCrawls() {
    try {
      const r = await fetch(`${API_URL}/crawls`);
      if (!r.ok) throw new Error();
      setCrawls(await r.json());
    } catch {
      setError('Ne mogu da učitam crawl-ove');
    }
  }

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((r) => r.json())
      .then((d) => setHealth(JSON.stringify(d)))
      .catch(() => setHealth('API nedostupan'));
    loadCrawls();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!url.trim()) return;

    setLoading(true);
    try {
      const r = await fetch(`${API_URL}/crawls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await r.json();
      if (!r.ok) {
        setError(data?.error || 'Greška pri pokretanju crawl-a');
      } else {
        setUrl('');
        await loadCrawls();
      }
    } catch {
      setError('API nije dostupan');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ fontFamily: 'sans-serif', padding: 32, maxWidth: 640 }}>
      <h1>SEO MVP Dashboard</h1>
      <p>API status: <code>{health}</code></p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8, marginTop: 24 }}>
        <input
          type="url"
          placeholder="https://primer.rs"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
          style={{ flex: 1, padding: '8px 12px', fontSize: 14 }}
        />
        <button type="submit" disabled={loading} style={{ padding: '8px 16px', cursor: 'pointer' }}>
          {loading ? 'Šaljem...' : 'Pokreni crawl'}
        </button>
      </form>

      {error && <p style={{ color: 'crimson', marginTop: 12 }}>{error}</p>}

      <h2 style={{ marginTop: 32 }}>Pokrenuti crawl-ovi</h2>
      {crawls.length === 0 ? (
        <p style={{ color: '#666' }}>Još nema nijednog crawl-a.</p>
      ) : (
        <ul style={{ paddingLeft: 20 }}>
          {crawls.map((c) => (
            <li key={c.id} style={{ marginBottom: 6 }}>
              <strong>{c.url}</strong> — <code>{c.status}</code>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

