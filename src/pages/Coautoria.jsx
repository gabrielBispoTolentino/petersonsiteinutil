import { useEffect, useMemo, useRef, useState } from 'react';
import { supabaseClient } from '../lib/supabase.js';
import PageShell from '../components/PageShell.jsx';

const CLUSTER_COLORS = ['red', 'amber', 'sky', 'violet', 'emerald', 'rose'];
const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 820;

function normalizeId(value) {
  return String(value ?? '').trim();
}

function createLayout(nodes) {
  if (nodes.length === 0) return [];

  const radius = Math.min(VIEW_WIDTH, VIEW_HEIGHT) / 2 - 120;
  return nodes.map((node, index) => {
    const angle = (index / nodes.length) * Math.PI * 2;
    const spread = 1 - Math.min(0.35, nodes.length / 80);
    const x = VIEW_WIDTH / 2 + Math.cos(angle) * radius * spread;
    const y = VIEW_HEIGHT / 2 + Math.sin(angle) * radius * spread;
    return {
      ...node,
      x,
      y,
    };
  });
}

function buildNetwork(authors, relations) {
  const authorMap = new Map(authors.map((author) => [normalizeId(author.id), {
    id: normalizeId(author.id),
    name: author.nome || `Autor ${author.id}`,
    fullName: author.nome_completo || '',
    collaborations: 0,
  }]));

  const articleAuthors = new Map();
  relations.forEach((relation) => {
    const articleId = normalizeId(relation.id_article);
    const authorId = normalizeId(relation.id_author);
    if (!authorMap.has(authorId) || !articleId) return;
    const list = articleAuthors.get(articleId) || new Set();
    list.add(authorId);
    articleAuthors.set(articleId, list);
  });

  const pairCounts = new Map();
  articleAuthors.forEach((authorSet) => {
    const authorsInArticle = Array.from(authorSet);
    for (let i = 0; i < authorsInArticle.length; i += 1) {
      for (let j = i + 1; j < authorsInArticle.length; j += 1) {
        const [a, b] = [authorsInArticle[i], authorsInArticle[j]].sort();
        const key = `${a}__${b}`;
        pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      }
    }
  });

  pairCounts.forEach((count, key) => {
    const [a, b] = key.split('__');
    const first = authorMap.get(a);
    const second = authorMap.get(b);
    if (first) first.collaborations += count;
    if (second) second.collaborations += count;
  });

  const allNodes = Array.from(authorMap.values()).filter((node) => node.collaborations > 0);
  const edges = Array.from(pairCounts.entries()).map(([key, count]) => {
    const [source, target] = key.split('__');
    return { source, target, count };
  });

  return { nodes: allNodes, edges };
}

function serializeSvg(svg) {
  const xml = new XMLSerializer().serializeToString(svg);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

export default function Coautoria() {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [minWeight, setMinWeight] = useState(2);
  const [maxAuthors, setMaxAuthors] = useState(28);
  const [selectedAuthorId, setSelectedAuthorId] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const svgRef = useRef(null);

  useEffect(() => {
    async function loadGraph() {
      setLoading(true);
      const [{ data: authors }, { data: relations, error: relationError }] = await Promise.all([
        supabaseClient.from('author').select('id, nome, nome_completo'),
        supabaseClient.from('article_author').select('id_article, id_author'),
      ]);

      if (!relationError && authors && relations) {
        const graph = buildNetwork(authors, relations);
        setNodes(graph.nodes);
        setEdges(graph.edges);
      } else {
        setNodes([]);
        setEdges([]);
      }

      setLoading(false);
    }
    loadGraph();
  }, []);

  const filteredNodes = useMemo(() => {
    const sorted = [...nodes].sort((a, b) => b.collaborations - a.collaborations);
    return sorted.slice(0, maxAuthors);
  }, [nodes, maxAuthors]);

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map((node) => node.id)), [filteredNodes]);

  const filteredEdges = useMemo(() => {
    return edges
      .filter((edge) => edge.count >= minWeight && filteredNodeIds.has(edge.source) && filteredNodeIds.has(edge.target))
      .sort((a, b) => b.count - a.count)
      .slice(0, 120);
  }, [edges, minWeight, filteredNodeIds]);

  const laidOutNodes = useMemo(() => createLayout(filteredNodes), [filteredNodes]);

  useEffect(() => {
    if (!selectedAuthorId && laidOutNodes.length > 0) {
      setSelectedAuthorId(laidOutNodes[0].id);
    }
  }, [laidOutNodes, selectedAuthorId]);

  const selectedAuthor = useMemo(
    () => laidOutNodes.find((node) => node.id === selectedAuthorId) || laidOutNodes[0],
    [laidOutNodes, selectedAuthorId]
  );

  const collaboratorEdges = useMemo(() => {
    if (!selectedAuthor) return [];
    return filteredEdges.filter((edge) => edge.source === selectedAuthor.id || edge.target === selectedAuthor.id);
  }, [filteredEdges, selectedAuthor]);

  const collaborators = useMemo(() => {
    if (!selectedAuthor) return [];
    return collaboratorEdges
      .map((edge) => {
        const friendId = edge.source === selectedAuthor.id ? edge.target : edge.source;
        const friend = laidOutNodes.find((node) => node.id === friendId);
        return {
          id: friendId,
          name: friend?.name || friendId,
          count: edge.count,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [collaboratorEdges, laidOutNodes, selectedAuthor]);

  const clusters = useMemo(() => {
    if (laidOutNodes.length === 0) return [];

    const adjacency = new Map();
    laidOutNodes.forEach((node) => adjacency.set(node.id, new Set()));
    filteredEdges.forEach((edge) => {
      adjacency.get(edge.source)?.add(edge.target);
      adjacency.get(edge.target)?.add(edge.source);
    });

    const visited = new Set();
    const groups = [];

    function explore(nodeId, group) {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);
      group.push(nodeId);
      adjacency.get(nodeId)?.forEach((neighbor) => explore(neighbor, group));
    }

    laidOutNodes.forEach((node) => {
      if (!visited.has(node.id)) {
        const group = [];
        explore(node.id, group);
        groups.push(group);
      }
    });

    return groups
      .sort((a, b) => b.length - a.length)
      .slice(0, 6)
      .map((group, index) => ({
        id: index + 1,
        name: `Cluster ${index + 1}`,
        count: group.length,
        color: CLUSTER_COLORS[index % CLUSTER_COLORS.length],
      }));
  }, [laidOutNodes, filteredEdges]);

  const saveGraph = async () => {
    if (!svgRef.current) return;
    const svg = svgRef.current;
    const serialized = serializeSvg(svg);
    const encoded = encodeURIComponent(serialized);
    const image = new Image();
    const canvas = document.createElement('canvas');
    canvas.width = VIEW_WIDTH;
    canvas.height = VIEW_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) return;
    image.onload = () => {
      context.fillStyle = '#0f172a';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'mapa-coautoria.png';
        link.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encoded}`;
  };

  return (
    <PageShell
      title="Mapa de Coautoria"
      description="Visualize conexões entre autores e descubra clusters de colaboração"
      backPath="/"
    >
      <div className="network-layout">
        <aside className="network-sidebar">
          <div className="panel-card">
            <h2>Visão Geral</h2>
            <p>Filtre os autores e conexões para destacar os colaboradores mais fortes.</p>
            <div className="panel-control">
              <label>Relíquias mínimas por vínculo</label>
              <input
                type="range"
                min="1"
                max="10"
                step="1"
                value={minWeight}
                onChange={(event) => setMinWeight(Number(event.target.value))}
              />
              <div className="range-meta">Peso mínimo: <strong>{minWeight}</strong></div>
            </div>

            <div className="panel-control">
              <label>Máximo de autores exibidos</label>
              <input
                type="range"
                min="10"
                max="60"
                step="2"
                value={maxAuthors}
                onChange={(event) => setMaxAuthors(Number(event.target.value))}
              />
              <div className="range-meta">Autores: <strong>{maxAuthors}</strong></div>
            </div>

            <div className="zoom-controls">
              <button type="button" className="btn-form btn-form-secondary" onClick={() => setZoomLevel((current) => Math.max(0.7, Number((current - 0.1).toFixed(2))))}>
                −
              </button>
              <span className="zoom-label">{zoomLevel.toFixed(1)}×</span>
              <button type="button" className="btn-form btn-form-secondary" onClick={() => setZoomLevel((current) => Math.min(3, Number((current + 0.1).toFixed(2))))}>
                +
              </button>
              <button type="button" className="btn-form btn-form-primary" onClick={saveGraph}>
                Salvar PNG
              </button>
            </div>
          </div>

          <div className="panel-card">
            <h3>Resumo</h3>
            <div className="summary-row">
              <span>Autores</span>
              <strong>{filteredNodes.length}</strong>
            </div>
            <div className="summary-row">
              <span>Conexões</span>
              <strong>{filteredEdges.length}</strong>
            </div>
            <div className="summary-row">
              <span>Clusters detectados</span>
              <strong>{clusters.length}</strong>
            </div>
          </div>
        </aside>

        <section className="network-main">
          <div className="network-header">
            <div>
              <span className="eyebrow">Mapa em rede</span>
              <h1>Distribuição de Coautoria</h1>
            </div>
            <button type="button" className="btn-form btn-form-secondary" onClick={saveGraph}>
              Exportar PNG
            </button>
          </div>

          <div className="network-card">
            {loading ? (
              <div className="network-empty">Carregando dados do Supabase...</div>
            ) : filteredNodes.length === 0 ? (
              <div className="network-empty">Nenhuma conexão de coautoria disponível.</div>
            ) : (
              <div className="network-stage">
                <svg
                  viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
                  className="network-canvas"
                  ref={svgRef}
                  onWheel={(event) => {
                    event.preventDefault();
                    const delta = event.deltaY < 0 ? 0.1 : -0.1;
                    setZoomLevel((current) => {
                      const next = Math.min(3, Math.max(0.7, current + delta));
                      return Number(next.toFixed(2));
                    });
                  }}
                >
                  <defs>
                    <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="rgba(96, 165, 250, 0.7)" />
                      <stop offset="100%" stopColor="rgba(168, 85, 247, 0.7)" />
                    </linearGradient>
                  </defs>
                  <g transform={`translate(${VIEW_WIDTH / 2} ${VIEW_HEIGHT / 2}) scale(${zoomLevel}) translate(${-VIEW_WIDTH / 2} ${-VIEW_HEIGHT / 2})`}>
                    {filteredEdges.map((edge, index) => {
                      const source = laidOutNodes.find((node) => node.id === edge.source);
                      const target = laidOutNodes.find((node) => node.id === edge.target);
                      if (!source || !target) return null;
                      return (
                        <line
                          key={`${edge.source}-${edge.target}-${index}`}
                          x1={source.x}
                          y1={source.y}
                          x2={target.x}
                          y2={target.y}
                          stroke="url(#lineGradient)"
                          strokeWidth={Math.max(1, Math.min(8, edge.count))}
                          strokeOpacity="0.35"
                        />
                      );
                    })}

                    {laidOutNodes.map((node) => {
                      const isActive = node.id === selectedAuthor?.id;
                      return (
                        <g key={node.id} className="network-node" onClick={() => setSelectedAuthorId(node.id)}>
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={isActive ? 20 : 14}
                            fill={isActive ? '#7c3aed' : '#60a5fa'}
                            stroke={isActive ? '#ffffff' : 'rgba(255,255,255,0.4)'}
                            strokeWidth={isActive ? 3 : 1}
                            opacity="0.98"
                          />
                          <text x={node.x} y={node.y + 28} className="network-text" dominantBaseline="hanging">
                            {node.name.split(' ')[0]}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
            )}
          </div>
        </section>

        <aside className="network-details">
          <div className="details-panel">
            <h3>Detalhes do Autor</h3>
            {!selectedAuthor ? (
              <p>Selecione um nó no mapa para ver detalhes.</p>
            ) : (
              <>
                <div className="detail-cell">
                  <span className="detail-label">Nome</span>
                  <strong>{selectedAuthor.name}</strong>
                </div>
                <div className="detail-cell">
                  <span className="detail-label">ID</span>
                  <span>{selectedAuthor.id}</span>
                </div>
                <div className="detail-cell">
                  <span className="detail-label">Total de coautorias</span>
                  <strong>{selectedAuthor.collaborations}</strong>
                </div>
                <div className="detail-group">
                  <span className="detail-label">Principais colaboradores</span>
                  {collaborators.length === 0 ? (
                    <p>Nenhum colaborador encontrado para este autor.</p>
                  ) : (
                    <ul className="collaborator-list">
                      {collaborators.slice(0, 6).map((collaborator) => (
                        <li key={collaborator.id}>
                          <span>{collaborator.name}</span>
                          <strong>{collaborator.count}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="details-panel">
            <div className="details-panel-header">
              <div>
                <span className="eyebrow">Clusters Identificados</span>
                <h3>Comunidades</h3>
              </div>
            </div>
            <div className="cluster-list">
              {clusters.map((cluster) => (
                <div key={cluster.id} className="cluster-chip">
                  <span className={`cluster-mark ${cluster.color}`} />
                  <div>
                    <div>{cluster.name}</div>
                    <span>{cluster.count} autores</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
