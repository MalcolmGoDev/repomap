import { NextRequest, NextResponse } from 'next/server';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  children?: FileNode[];
  size?: number;
  extension?: string;
}

interface GitHubContent {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
}

// Parse GitHub URL to extract owner and repo
function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  const patterns = [
    /github\.com\/([^\/]+)\/([^\/]+)/,
    /^([^\/]+)\/([^\/]+)$/,
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return { 
        owner: match[1], 
        repo: match[2].replace(/\.git$/, '').split(/[?#]/)[0] 
      };
    }
  }
  return null;
}

// Get file extension
function getExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length > 1) {
    return parts[parts.length - 1].toLowerCase();
  }
  return '';
}

// Map extensions to languages
const extToLanguage: { [key: string]: string } = {
  js: 'JavaScript',
  jsx: 'JavaScript',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  py: 'Python',
  rb: 'Ruby',
  go: 'Go',
  rs: 'Rust',
  java: 'Java',
  kt: 'Kotlin',
  swift: 'Swift',
  php: 'PHP',
  cs: 'C#',
  cpp: 'C++',
  c: 'C',
  h: 'C',
  css: 'CSS',
  scss: 'SCSS',
  html: 'HTML',
  vue: 'Vue',
  svelte: 'Svelte',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  md: 'Markdown',
  sql: 'SQL',
  sh: 'Shell',
  bash: 'Shell',
};

// Fetch repo contents recursively (limited depth to avoid rate limits)
async function fetchRepoContents(
  owner: string,
  repo: string,
  path: string = '',
  depth: number = 0,
  maxDepth: number = 3
): Promise<FileNode[]> {
  if (depth > maxDepth) return [];
  
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  
  const res = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'RepoMap-App',
    },
  });
  
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error('Repository not found. Make sure it\'s public.');
    }
    if (res.status === 403) {
      throw new Error('Rate limited. Try again in a minute.');
    }
    throw new Error(`GitHub API error: ${res.status}`);
  }
  
  const contents: GitHubContent[] = await res.json();
  
  if (!Array.isArray(contents)) {
    return [];
  }
  
  const nodes: FileNode[] = [];
  
  for (const item of contents) {
    const node: FileNode = {
      name: item.name,
      path: item.path,
      type: item.type === 'dir' ? 'dir' : 'file',
    };
    
    if (item.type === 'file') {
      node.size = item.size;
      node.extension = getExtension(item.name);
    } else if (item.type === 'dir') {
      // Skip common non-essential directories
      const skipDirs = ['node_modules', '.git', 'vendor', 'dist', 'build', '.next', '__pycache__', '.cache', 'coverage'];
      if (!skipDirs.includes(item.name)) {
        node.children = await fetchRepoContents(owner, repo, item.path, depth + 1, maxDepth);
      }
    }
    
    nodes.push(node);
  }
  
  return nodes;
}

// Calculate stats from file tree
function calculateStats(node: FileNode): {
  totalFiles: number;
  totalDirs: number;
  languages: { [key: string]: number };
  topFolders: string[];
} {
  let totalFiles = 0;
  let totalDirs = 0;
  const languages: { [key: string]: number } = {};
  const topFolders: string[] = [];
  
  function traverse(n: FileNode, isTop: boolean = false) {
    if (n.type === 'file') {
      totalFiles++;
      if (n.extension && extToLanguage[n.extension]) {
        const lang = extToLanguage[n.extension];
        languages[lang] = (languages[lang] || 0) + 1;
      }
    } else {
      totalDirs++;
      if (isTop) {
        topFolders.push(n.name);
      }
      n.children?.forEach(child => traverse(child, false));
    }
  }
  
  node.children?.forEach(child => traverse(child, true));
  
  return { totalFiles, totalDirs, languages, topFolders };
}

// Fetch repo info
async function fetchRepoInfo(owner: string, repo: string): Promise<{ name: string; description: string }> {
  const url = `https://api.github.com/repos/${owner}/${repo}`;
  
  const res = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'RepoMap-App',
    },
  });
  
  if (!res.ok) {
    return { name: repo, description: '' };
  }
  
  const data = await res.json();
  return {
    name: data.name || repo,
    description: data.description || '',
  };
}

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json();

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    const parsed = parseGitHubUrl(url);
    if (!parsed) {
      return NextResponse.json({ error: 'Invalid GitHub URL' }, { status: 400 });
    }

    const { owner, repo } = parsed;

    // Fetch repo info and contents in parallel
    const [repoInfo, contents] = await Promise.all([
      fetchRepoInfo(owner, repo),
      fetchRepoContents(owner, repo),
    ]);

    // Build the tree structure
    const structure: FileNode = {
      name: repoInfo.name,
      path: '',
      type: 'dir',
      children: contents,
    };

    // Calculate stats
    const stats = calculateStats(structure);

    return NextResponse.json({
      name: repoInfo.name,
      description: repoInfo.description,
      structure,
      stats,
    });

  } catch (error) {
    console.error('Analysis error:', error);
    const message = error instanceof Error ? error.message : 'Failed to analyze repository';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
