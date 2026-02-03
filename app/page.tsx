'use client';

import { useState } from 'react';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  children?: FileNode[];
  size?: number;
  extension?: string;
}

interface RepoData {
  name: string;
  description: string;
  structure: FileNode;
  stats: {
    totalFiles: number;
    totalDirs: number;
    languages: { [key: string]: number };
    topFolders: string[];
  };
}

export default function Home() {
  const [repoUrl, setRepoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [repoData, setRepoData] = useState<RepoData | null>(null);

  async function analyzeRepo(e: React.FormEvent) {
    e.preventDefault();
    if (!repoUrl.trim() || loading) return;

    setLoading(true);
    setError('');
    setRepoData(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: repoUrl.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze repo');
      }

      setRepoData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <header className="border-b border-gray-800">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold">
            <span className="text-purple-400">Repo</span>Map
          </h1>
          <p className="text-gray-400 mt-1">
            Turn any GitHub repo into a beautiful architecture diagram
          </p>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Input */}
        <form onSubmit={analyzeRepo} className="mb-8">
          <div className="flex gap-3">
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
              className="flex-1 px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !repoUrl.trim()}
              className="px-6 py-3 bg-purple-600 rounded-lg font-medium hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Analyzing...' : 'Analyze'}
            </button>
          </div>
        </form>

        {/* Error */}
        {error && (
          <div className="mb-8 p-4 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200">
            {error}
          </div>
        )}

        {/* Results */}
        {repoData && (
          <div className="space-y-8">
            {/* Repo Info */}
            <div className="p-6 bg-gray-900 rounded-xl border border-gray-800">
              <h2 className="text-2xl font-bold text-white">{repoData.name}</h2>
              {repoData.description && (
                <p className="text-gray-400 mt-2">{repoData.description}</p>
              )}
              
              {/* Stats */}
              <div className="flex flex-wrap gap-4 mt-4">
                <div className="px-3 py-1 bg-gray-800 rounded-full text-sm">
                  📁 {repoData.stats.totalDirs} folders
                </div>
                <div className="px-3 py-1 bg-gray-800 rounded-full text-sm">
                  📄 {repoData.stats.totalFiles} files
                </div>
              </div>

              {/* Languages */}
              {Object.keys(repoData.stats.languages).length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-medium text-gray-400 mb-2">Languages</h3>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(repoData.stats.languages)
                      .sort(([,a], [,b]) => b - a)
                      .slice(0, 8)
                      .map(([lang, count]) => (
                        <div key={lang} className="px-3 py-1 bg-purple-500/20 text-purple-300 rounded-full text-sm">
                          {lang}: {count}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Architecture Diagram */}
            <div className="p-6 bg-gray-900 rounded-xl border border-gray-800">
              <h3 className="text-lg font-semibold mb-4">Architecture</h3>
              <ArchitectureDiagram structure={repoData.structure} stats={repoData.stats} />
            </div>

            {/* File Tree */}
            <div className="p-6 bg-gray-900 rounded-xl border border-gray-800">
              <h3 className="text-lg font-semibold mb-4">File Structure</h3>
              <FileTree node={repoData.structure} />
            </div>
          </div>
        )}

        {/* Empty state */}
        {!repoData && !loading && !error && (
          <div className="text-center py-16 text-gray-500">
            <p className="text-lg">Paste a GitHub URL to visualize its architecture</p>
            <p className="mt-2 text-sm">Try: https://github.com/vercel/next.js</p>
          </div>
        )}
      </main>
    </div>
  );
}

function ArchitectureDiagram({ structure, stats }: { structure: FileNode; stats: RepoData['stats'] }) {
  const folders = structure.children?.filter(c => c.type === 'dir') || [];
  const files = structure.children?.filter(c => c.type === 'file') || [];
  
  // Color mapping for common folder types
  const folderColors: { [key: string]: string } = {
    src: '#8B5CF6',
    app: '#8B5CF6',
    pages: '#8B5CF6',
    components: '#3B82F6',
    lib: '#10B981',
    utils: '#10B981',
    hooks: '#F59E0B',
    styles: '#EC4899',
    public: '#6366F1',
    assets: '#6366F1',
    api: '#EF4444',
    tests: '#84CC16',
    __tests__: '#84CC16',
    docs: '#06B6D4',
    config: '#F97316',
  };

  const getColor = (name: string) => {
    const lower = name.toLowerCase();
    return folderColors[lower] || '#6B7280';
  };

  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 800 400" className="w-full max-w-4xl mx-auto">
        {/* Background */}
        <rect width="800" height="400" fill="#0a0a0a" rx="8" />
        
        {/* Root node */}
        <g transform="translate(400, 50)">
          <rect x="-60" y="-20" width="120" height="40" rx="8" fill="#1F2937" stroke="#374151" strokeWidth="2" />
          <text x="0" y="5" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">
            {structure.name}
          </text>
        </g>

        {/* Folder nodes */}
        {folders.slice(0, 8).map((folder, i) => {
          const total = Math.min(folders.length, 8);
          const angle = (Math.PI / (total + 1)) * (i + 1);
          const x = 400 + Math.cos(angle - Math.PI/2) * 250;
          const y = 200 + Math.sin(angle - Math.PI/2) * 120;
          const color = getColor(folder.name);
          
          const childCount = folder.children?.length || 0;
          const radius = Math.min(50, 30 + childCount * 2);
          
          return (
            <g key={folder.path}>
              {/* Connection line */}
              <line x1="400" y1="70" x2={x} y2={y - radius} stroke="#374151" strokeWidth="2" />
              
              {/* Folder circle */}
              <circle cx={x} cy={y} r={radius} fill={color} opacity="0.8" />
              <text x={x} y={y - 5} textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">
                {folder.name}
              </text>
              <text x={x} y={y + 12} textAnchor="middle" fill="white" fontSize="10" opacity="0.7">
                {childCount} items
              </text>
            </g>
          );
        })}

        {/* Legend */}
        <g transform="translate(20, 350)">
          <text fill="#6B7280" fontSize="10">
            Circle size = number of items • Colors indicate folder type
          </text>
        </g>
      </svg>
    </div>
  );
}

function FileTree({ node, depth = 0 }: { node: FileNode; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  
  if (node.type === 'file') {
    return (
      <div className="flex items-center gap-2 py-1" style={{ paddingLeft: depth * 16 }}>
        <span className="text-gray-500">📄</span>
        <span className="text-gray-300 text-sm">{node.name}</span>
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 py-1 hover:bg-gray-800 w-full text-left rounded"
        style={{ paddingLeft: depth * 16 }}
      >
        <span className="text-gray-500">{expanded ? '📂' : '📁'}</span>
        <span className="text-gray-200 text-sm font-medium">{node.name}</span>
        {node.children && (
          <span className="text-gray-500 text-xs">({node.children.length})</span>
        )}
      </button>
      
      {expanded && node.children && (
        <div>
          {node.children
            .sort((a, b) => {
              if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
              return a.name.localeCompare(b.name);
            })
            .map((child) => (
              <FileTree key={child.path} node={child} depth={depth + 1} />
            ))}
        </div>
      )}
    </div>
  );
}
