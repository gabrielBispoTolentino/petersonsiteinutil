import { useEffect, useMemo, useState } from 'react';
import { supabaseClient } from '../lib/supabase.js';
import PageShell from '../components/PageShell.jsx';

const ACCESS_CATEGORIES = [
  { key: 'gold', label: 'Gold OA', color: '#f59e0b', matcher: /gold/i },
  { key: 'green', label: 'Green OA', color: '#10b981', matcher: /green/i },
  { key: 'hybrid', label: 'Hybrid Gold', color: '#3b82f6', matcher: /hybrid/i },
  { key: 'bronze', label: 'Bronze OA', color: '#6b7280', matcher: /bronze/i },
  { key: 'restrito', label: 'Restrito', color: '#9ca3af', matcher: /restrito|restricted|closed/i },
  { key: 'outro', label: 'Outro', color: '#d1d5db', matcher: null },
];

const LANGUAGE_PRIORITIES = ['English', 'Spanish', 'Portuguese', 'French', 'Italian', 'German'];

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function normalizeAccess(value) {
  if (!value) return 'outro';
  const text = String(value).trim();
  for (const category of ACCESS_CATEGORIES) {
    if (category.matcher && category.matcher.test(text)) return category.key;
  }
  return 'outro';
}

function normalizeLanguage(value) {
  if (!value) return 'Outro';
  const text = String(value).trim();
  if (/english/i.test(text)) return 'English';
  if (/spanish|español/i.test(text)) return 'Spanish';
  if (/portuguese|português/i.test(text)) return 'Portuguese';
  if (/french|français/i.test(text)) return 'French';
  if (/italian|italiano/i.test(text)) return 'Italian';
  if (/german|deutsch/i.test(text)) return 'German';
  return 'Outro';
}

export default function PerfilColecao() {
  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState([]);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const { data, error } = await supabaseClient
        .from('article')
        .select('publication_access, language');

      if (error || !data) {
        setLoading(false);
        return;
      }

      setArticles(data.map((item) => ({
        publication_access: item.publication_access || '',
        language: item.language || '',
      })));
      setLoading(false);
    }

    loadData();
  }, []);

  const stats = useMemo(() => {
    const total = articles.length;
    return {
      total,
    };
  }, [articles]);

  const accessData = useMemo(() => {
    const counts = ACCESS_CATEGORIES.reduce((acc, item) => ({ ...acc, [item.key]: 0 }), {});
    articles.forEach((article) => {
      const key = normalizeAccess(article.publication_access);
      counts[key] = (counts[key] || 0) + 1;
    });
    return ACCESS_CATEGORIES.map((item) => ({
      ...item,
      count: counts[item.key],
      percent: counts[item.key] ? Math.round((counts[item.key] / Math.max(1, stats.total)) * 100) : 0,
    }));
  }, [articles, stats.total]);

  const languageData = useMemo(() => {
    const counts = {};
    articles.forEach((article) => {
      const lang = normalizeLanguage(article.language);
      counts[lang] = (counts[lang] || 0) + 1;
    });

    const sorted = Object.entries(counts)
      .map(([language, count]) => ({ language, count }))
      .sort((a, b) => {
        const aIndex = LANGUAGE_PRIORITIES.indexOf(a.language);
        const bIndex = LANGUAGE_PRIORITIES.indexOf(b.language);
        if (aIndex !== -1 || bIndex !== -1) return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
        return b.count === b.count ? b.count - a.count : 0;
      });

    return sorted.map((item) => ({
      ...item,
      percent: Math.round((item.count / Math.max(1, stats.total)) * 100),
    }));
  }, [articles, stats.total]);

  const donutStyle = useMemo(() => {
    const total = accessData.reduce((sum, item) => sum + item.count, 0);
    if (!total) return { background: 'rgba(255,255,255,0.05)' };
    let offset = 0;
    const segments = accessData
      .filter((item) => item.count > 0)
      .map((item) => {
        const slice = (item.count / total) * 100;
        const start = offset;
        offset += slice;
        return `${item.color} ${start}% ${offset}%`;
      });
    return { background: `conic-gradient(${segments.join(', ')})` };
  }, [accessData]);

  return (
    <PageShell
      title="Perfil da coleção"
      description="Distribuição de acesso aberto e idiomas de publicação"
      backPath="/"
    >
      <div className="dashboard-hero">
        <div>
          <span className="dashboard-tag">SCOPUS · {formatNumber(stats.total)} ARTIGOS</span>
          <h1>Perfil da coleção</h1>
          <p>Resumo da base de Meliponicultura por modalidade de acesso e idioma de publicação.</p>
        </div>
      </div>

      <div className="charts-grid">
        <section className="chart-card">
          <div className="chart-header">
            <div>
              <p className="chart-eyebrow">Acesso Aberto</p>
              <h2>Distribuição por modalidade</h2>
            </div>
            <span className="chart-pill">N={formatNumber(stats.total)}</span>
          </div>
          <div className="chart-body chart-body-alt">
            <div className="donut-panel">
              <div className="donut-chart" style={donutStyle}>
                <div className="donut-center">{formatNumber(stats.total)}</div>
              </div>
              <div className="donut-legend">
                {accessData.map((item) => (
                  <div key={item.key} className="legend-item">
                    <span className="legend-swatch" style={{ background: item.color }} />
                    <div>
                      <strong>{item.label}</strong>
                      <span>{item.count} artigos · {item.percent}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="chart-card">
          <div className="chart-header">
            <div>
              <p className="chart-eyebrow">Idioma de Publicação</p>
              <h2>Distribuição dos artigos por língua original</h2>
            </div>
            <span className="chart-pill">N={formatNumber(stats.total)}</span>
          </div>
          <div className="chart-body chart-body-alt language-chart">
            {languageData.length === 0 ? (
              <div className="empty-state">Nenhum dado de idioma disponível.</div>
            ) : (
              languageData.map((item) => (
                <div key={item.language} className="language-row">
                  <div className="language-label">
                    <strong>{item.language}</strong>
                    <span>{item.percent}%</span>
                  </div>
                  <div className="language-bar-holder">
                    <div className="language-bar" style={{ width: `${Math.max(6, item.percent)}%` }} />
                  </div>
                  <div className="language-value">{item.count}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
