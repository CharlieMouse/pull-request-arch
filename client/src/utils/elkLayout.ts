import ELK, { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js';
import { FileBadge, NodeComment, PlanDoc, PlanNode } from '../types';

const elk = new ELK();

export interface PositionedNode {
  id: string;
  title: string;
  description?: string;
  status?: 'existing' | 'proposed';
  fileBadges?: FileBadge[];
  comments?: NodeComment[];
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  isContainer: boolean;
}

export interface PositionedEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  points: Array<{ x: number; y: number }>;
}

export interface LayoutResult {
  width: number;
  height: number;
  nodes: PositionedNode[];
  edges: PositionedEdge[];
}

function estimateLeafSize(node: PlanNode): { width: number; height: number } {
  const titleLen = node.title.length;
  const descLen = node.description?.length ?? 0;
  const badgeCount = node.fileBadges?.length ?? 0;
  const width = Math.max(
    230,
    Math.min(320, Math.max(titleLen * 8.5 + 44, Math.min(descLen, 44) * 6.5 + 36))
  );
  const descLines = node.description ? Math.ceil(node.description.length / 32) : 0;
  const badgeRows = badgeCount > 0 ? badgeCount : 0;
  const height = 44 + descLines * 17 + badgeRows * 26 + 16;
  return { width, height };
}

function toElkNode(node: PlanNode): ElkNode {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  if (!hasChildren) {
    const { width, height } = estimateLeafSize(node);
    return { id: node.id, width, height };
  }
  const topPad = node.description ? 66 : 48;
  return {
    id: node.id,
    layoutOptions: {
      'elk.padding': `[top=${topPad},left=20,bottom=20,right=20]`,
      'elk.spacing.nodeNode': '24',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
    },
    children: node.children!.map(toElkNode),
  };
}

function collectMetadata(
  nodes: PlanNode[],
  map: Map<string, PlanNode> = new Map()
): Map<string, PlanNode> {
  for (const n of nodes) {
    map.set(n.id, n);
    if (n.children) collectMetadata(n.children, map);
  }
  return map;
}

export async function computePlanLayout(planDoc: PlanDoc): Promise<LayoutResult> {
  if (!planDoc.nodes || planDoc.nodes.length === 0) {
    return { width: 600, height: 300, nodes: [], edges: [] };
  }

  const metaMap = collectMetadata(planDoc.nodes);
  const validIds = new Set(metaMap.keys());

  const elkEdges: ElkExtendedEdge[] = (planDoc.edges ?? [])
    .filter((e) => validIds.has(e.source) && validIds.has(e.target))
    .map((e) => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
      labels: e.label ? [{ text: e.label }] : undefined,
    }));

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '88',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    },
    children: planDoc.nodes.map(toElkNode),
    edges: elkEdges,
  };

  const laidOut = await elk.layout(graph);

  const positionedNodes: PositionedNode[] = [];
  const walk = (elkNode: ElkNode, offsetX: number, offsetY: number, depth: number) => {
    for (const child of elkNode.children ?? []) {
      const absX = offsetX + (child.x ?? 0);
      const absY = offsetY + (child.y ?? 0);
      const meta = metaMap.get(child.id);
      const isContainer = Boolean(child.children && child.children.length > 0);
      if (meta) {
        positionedNodes.push({
          id: child.id,
          title: meta.title,
          description: meta.description,
          status: meta.status,
          fileBadges: meta.fileBadges,
          comments: meta.comments,
          x: absX,
          y: absY,
          width: child.width ?? 220,
          height: child.height ?? 80,
          depth,
          isContainer,
        });
      }
      if (isContainer) {
        walk(child, absX, absY, depth + 1);
      }
    }
  };

  walk(laidOut, 0, 0, 0);

  const positionedEdges: PositionedEdge[] = (laidOut.edges ?? []).map((edge) => {
    const section = edge.sections?.[0];
    const points: Array<{ x: number; y: number }> = [];
    if (section) {
      points.push(section.startPoint);
      if (section.bendPoints) points.push(...section.bendPoints);
      points.push(section.endPoint);
    }
    const orig = planDoc.edges.find((e) => e.id === edge.id);
    return {
      id: edge.id,
      source: orig?.source ?? '',
      target: orig?.target ?? '',
      label: orig?.label,
      points,
    };
  });

  return {
    width: Math.max(800, (laidOut.width ?? 800) + 40),
    height: Math.max(420, (laidOut.height ?? 420) + 40),
    nodes: positionedNodes,
    edges: positionedEdges,
  };
}
