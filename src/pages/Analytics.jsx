import { useEffect, useMemo, useState } from 'react';
import { supabaseClient } from '../lib/supabase.js';
import PageShell from '../components/PageShell.jsx';

const YEAR_RANGE = Array.from({ length: 16 }, (_, index) => 2011 + index);

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function computeHIndex(values) {
  const sorted = [...values].sort((a, b) => b - a);
  let h = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i] >= i + 1) h = i + 1;
    else break;
  }
  return h;
}

function buildAxisLabels(max) {
  if (max <= 0) return [0, 0, 0, 0];
  return [
    max,
    Math.ceil(max * 0.75),
    Math.ceil(max * 0.5),
    Math.ceil(max * 0.25),
  ];
}

export default function Analytics() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    articles: 0,
    authors: 0,
    totalCitations: 0,
    avgCitations: 0,
    hIndex: 0,
    openAccessPct: 0,
  });
  const [yearly, setYearly] = useState([]);

  useEffect(() => {
    async function loadMetrics() {
      setLoading(true);
      const [{ data: articlesData, error: articlesError }, { data: authorsData, error: authorsError }] = await Promise.all([
        supabaseClient.from('article').select('year, qt_cited, publication_access'),
        supabaseClient.from('author').select('id'),
      ]);

      if (articlesError || authorsError || !articlesData) {
        setLoading(false);
        return;
      }

      const cleanedArticles = articlesData.map((item) => ({
        year: Number(item.year) || null,
        qt_cited: Number(item.qt_cited) || 0,
        publication_access: item.publication_access || '',
      }));

      const articlesCount = cleanedArticles.length;
      const authorCount = authorsData?.length || 0;
      const totalCitations = cleanedArticles.reduce((sum, item) => sum + item.qt_cited, 0);
      const avgCitations = articlesCount > 0 ? totalCitations / articlesCount : 0;
      const hIndex = computeHIndex(cleanedArticles.map((item) => item.qt_cited));
      const openAccessCount = cleanedArticles.filter((item) => item.publication_access?.toLowerCase().includes('open access')).length;
      const openAccessPct = articlesCount > 0 ? (openAccessCount / articlesCount) * 100 : 0;

      const years = YEAR_RANGE.map((year) => ({
        year,
        publications: cleanedArticles.filter((item) => item.year === year).length,
        citations: cleanedArticles.filter((item) => item.year === year).reduce((sum, item) => sum + item.qt_cited, 0),
      }));

      const cumulative = years.map((item, index) => ({
        ...item,
        accumulated: years.slice(0, index + 1).reduce((sum, year) => sum + year.publications, 0),
      }));

      setStats({
        articles: articlesCount,
        authors: authorCount,
        totalCitations,
        avgCitations,
        hIndex,
        openAccessPct,
      });
      setYearly(cumulative);
      setLoading(false);
    }

    loadMetrics();
  }, []);

  const maxPublications = useMemo(() => Math.max(1, ...yearly.map((year) => year.publications)), [yearly]);
  const maxCitations = useMemo(() => Math.max(1, ...yearly.map((year) => year.citations)), [yearly]);
  const publicationAxis = useMemo(() => buildAxisLabels(maxPublications), [maxPublications]);
  const citationAxis = useMemo(() => buildAxisLabels(maxCitations), [maxCitations]);
  const publicationTop = publicationAxis[0] || 1;
  const citationTop = citationAxis[0] || 1;
  const highlightYear = useMemo(() => {
    if (yearly.length === 0) return null;
    return yearly.reduce((best, current) => (current.citations > best.citations ? current : best), yearly[0]).year;
  }, [yearly]);

  return (
    <PageShell
      title="Dashboard Bibliométrico"
      description="Resumo dos seus artigos, autores e tendências de citação"
      backPath="/"
    >
      <div className="dashboard-hero">
        <div>
          <span className="dashboard-tag">SCOPUS · {stats.articles} ARTIGOS · 1978–2026</span>
          <h1>Dashboard Bibliométrico — Meliponicultura</h1>
          <p>Visualize os dados bibliométricos da coleção com métricas-chave e tendências temporais.</p>
        </div>
      </div>

      <div className="metrics-grid">
        <article className="metric-card">
          <span className="metric-title">Artigos</span>
          <strong className="metric-value">{loading ? '—' : formatNumber(stats.articles)}</strong>
        </article>
        <article className="metric-card">
          <span className="metric-title">Autores únicos</span>
          <strong className="metric-value">{loading ? '—' : formatNumber(stats.authors)}</strong>
        </article>
        <article className="metric-card">
          <span className="metric-title">Total de citações</span>
          <strong className="metric-value">{loading ? '—' : formatNumber(stats.totalCitations)}</strong>
        </article>
        <article className="metric-card">
          <span className="metric-title">Média de citações</span>
          <strong className="metric-value">{loading ? '—' : formatNumber(Math.round(stats.avgCitations * 10) / 10)}</strong>
        </article>
        <article className="metric-card">
          <span className="metric-title">H-index da coleção</span>
          <strong className="metric-value">{loading ? '—' : stats.hIndex}</strong>
        </article>
        <article className="metric-card">
          <span className="metric-title">Open Access</span>
          <strong className="metric-value">{loading ? '—' : `${Math.round(stats.openAccessPct)}%`}</strong>
        </article>
      </div>

      <div className="charts-grid">
        <section className="chart-card">
          <div className="chart-header">
            <div>
              <p className="chart-eyebrow">Publicações por Ano</p>
              <h2>2011–2026 · Linha: acumulado</h2>
            </div>
            <span className="chart-pill">Acumulado</span>
          </div>
          <div className="chart-body">
            <div className="chart-axis-left">
              {publicationAxis.map((value) => (
                <span key={value}>{formatNumber(value)}</span>
              ))}
              <span>0</span>
            </div>
            <div className="chart-plot">
              <div className="bar-row">
                {yearly.map((year) => {
                  const height = year.publications === 0 ? 0 : (year.publications / publicationTop) * 100;
                  return (
                    <div key={year.year} className="bar-column">
                      <div className="bar" style={{ height: `${height}%` }}>
                        <span>{year.publications || ''}</span>
                      </div>
                      <small>{year.year}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="chart-card">
          <div className="chart-header">
            <div>
              <p className="chart-eyebrow">Citações por Ano de Publicação</p>
              <h2>Total acumulado de citações recebidas por coorte</h2>
            </div>
            <span className="chart-pill">Citações</span>
          </div>
          <div className="chart-body">
            <div className="chart-axis-left">
              {citationAxis.map((value) => (
                <span key={value}>{formatNumber(value)}</span>
              ))}
              <span>0</span>
            </div>
            <div className="chart-plot">
              <div className="bar-row">
                {yearly.map((year) => {
                  const height = year.citations === 0 ? 0 : (year.citations / citationTop) * 100;
                  return (
                    <div key={year.year} className="bar-column">
                      <div className={`bar ${year.year === highlightYear ? 'bar-highlight' : ''}`} style={{ height: `${height}%` }}>
                        <span>{year.citations > 0 ? formatNumber(year.citations) : ''}</span>
                      </div>
                      <small>{year.year}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
