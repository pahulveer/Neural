export type GraphNodeType = "hypothesis" | "paper" | "dataset" | "task";

export interface GraphNodeRecord {
  id: string;
  type: GraphNodeType;
  label: string;
  refId: string | null;
  posX: number;
  posY: number;
  isActive: boolean;
}

export interface GraphEdgeRecord {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  label: string;
}

export interface GraphLinkOption {
  id: string;
  kind: "task" | "reference";
  label: string;
  code?: string;
}
