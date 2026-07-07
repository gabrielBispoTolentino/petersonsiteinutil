import { useEffect, useMemo, useState } from 'react';
import { supabaseClient } from '../lib/supabase.js';
import PageShell from '../components/PageShell.jsx';

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function buildBarWidth(value, max) {
  if (max <= 0) return '0%';
  return `${Math.max(6, Math.round((value / max) * 100))}%`;
}

export default function Artigos() {
  const [loading, setLoading] = useState(true);
  const [topJournals, setTopJournals] = useState([]);
  const [topAuthors, setTopAuthors] = useState([]);
  const [stats, setStats] = useState({ total: 0, minYear: '—', maxYear: '—' });

  useEffect(() => {
    async function loadRanking() {
      setLoading(true);

      const [articlesResult, articleAuthorResult, authorsResult] = await Promise.all([
        supabaseClient.from('article').select('source_title, year'),
        supabaseClient.from('article_author').select('id_author'),
        supabaseClient.from('author').select('id, nome, nome_completo'),
      ]);

      if (
        articlesResult.error ||
        articleAuthorResult.error ||
        authorsResult.error ||
        !articlesResult.data ||
        !articleAuthorResult.data ||
        !authorsResult.data
      ) {
        setLoading(false);
        return;
      }

      const journals = articlesResult.data.reduce((acc, article) => {
        const source = article.source_title?.trim() || 'SEM DADOS';
        acc[source] = (acc[source] || 0) + 1;
        return acc;
      }, {});

      const topJournalsList = Object.entries(journals)
        .map(([source_title, count]) => ({ source_title, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 15);

      const authorCounts = articleAuthorResult.data.reduce((acc, link) => {
        const authorId = link.id_author;
        if (!authorId) return acc;
        acc[authorId] = (acc[authorId] || 0) + 1;
        return acc;
      }, {});

      const authorMap = Object.fromEntries(authorsResult.data.map((author) => [author.id, author]));
      const topAuthorsList = Object.entries(authorCounts)
        .map(([authorId, count]) => ({
          authorId,
          count,
          nome: authorMap[authorId]?.nome || authorId,
          nome_completo: authorMap[authorId]?.nome_completo || '',
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);

      const years = articlesResult.data
        .map((article) => Number(article.year))
        .filter((year) => Number.isFinite(year));

      setStats({
        total: articlesResult.data.length,
        minYear: years.length ? Math.min(...years) : '—',
        maxYear: years.length ? Math.max(...years) : '—',
      });
      setTopJournals(topJournalsList);
      setTopAuthors(topAuthorsList);
      setLoading(false);
    }

    loadRanking();
  }, []);

  const journalMax = useMemo(() => Math.max(1, ...topJournals.map((item) => item.count)), [topJournals]);
  const authorMax = useMemo(() => Math.max(1, ...topAuthors.map((item) => item.count)), [topAuthors]);

  return (
    <PageShell
      title="Dashboard Bibliométrico"
      description="Ranking dos principais periódicos e autores da base de pesquisa"
      backPath="/"
    >
      <div className="dashboard-hero">
        <div>
          <span className="dashboard-tag">SCOPUS · {formatNumber(stats.total)} ARTIGOS · {stats.minYear}–{stats.maxYear}</span>
          <h1>Dashboard Bibliométrico — Meliponicultura</h1>
          <p>Veja os periódicos e autores mais produtivos da coleção em uma visualização comparativa.</p>
        </div>
      </div>

      <div className="section-pill">PERIÓDICOS E AUTORES</div>

      <div className="rankings-grid">
        <section className="ranking-card">
          <div className="ranking-card-header">
            <div>
              <p className="ranking-eyebrow">Top 15 Periódicos</p>
              <h2>por volume</h2>
            </div>
            <div className="card-actions">
              <button type="button" title="Expandir">⤢</button>
              <button type="button" title="Bloquear">🔒</button>
            </div>
          </div>
          <div className="ranking-card-copy">Número de artigos publicados</div>
          <div className="ranking-table-wrap">
            <table className="ranking-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Periódico</th>
                  <th>Progresso</th>
                  <th>N</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="empty-state">Carregando dados...</td>
                  </tr>
                ) : topJournals.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-state">Nenhum periódico encontrado.</td>
                  </tr>
                ) : (
                  topJournals.map((journal, index) => (
                    <tr key={`${journal.source_title}-${index}`}>
                      <td className="rank-number">{index + 1}</td>
                      <td>
                        <div className="rank-title" title={journal.source_title}>{journal.source_title}</div>
                      </td>
                      <td>
                        <div className="rank-bar-holder">
                          <div className="rank-bar" style={{ width: buildBarWidth(journal.count, journalMax) }} />
                        </div>
                      </td>
                      <td className="rank-value">{journal.count}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ranking-card">
          <div className="ranking-card-header">
            <div>
              <p className="ranking-eyebrow">Top 20 Autores</p>
              <h2>por produtividade</h2>
            </div>
            <div className="card-actions">
              <button type="button" title="Expandir">⤢</button>
              <button type="button" title="Bloquear">🔒</button>
            </div>
          </div>
          <div className="ranking-card-copy">Número de artigos na base</div>
          <div className="ranking-table-wrap">
            <table className="ranking-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Autor</th>
                  <th>Progresso</th>
                  <th>N</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="empty-state">Carregando dados...</td>
                  </tr>
                ) : topAuthors.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-state">Nenhum autor encontrado.</td>
                  </tr>
                ) : (
                  topAuthors.map((author, index) => (
                    <tr key={`${author.authorId}-${index}`}>
                      <td className="rank-number">{index + 1}</td>
                      <td>
                        <div className="rank-title" title={author.nome_completo || author.nome}>
                          {author.nome}
                          {author.nome_completo ? <span className="rank-subtitle">{author.nome_completo}</span> : null}
                        </div>
                      </td>
                      <td>
                        <div className="rank-bar-holder">
                          <div className="rank-bar rank-bar-alt" style={{ width: buildBarWidth(author.count, authorMax) }} />
                        </div>
                      </td>
                      <td className="rank-value">{author.count}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
