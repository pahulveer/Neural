import { eq } from "drizzle-orm";
import { auth } from "../lib/auth";
import { db } from "./index";
import {
  comments,
  graphEdges,
  graphNodes,
  milestones,
  notes,
  references,
  tasks,
  user,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "./schema";

const WORKSPACE_ID = "ws-sparse-circuits";

async function ensureDemoUser(params: {
  name: string;
  email: string;
  username: string;
  password: string;
}): Promise<string> {
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, params.username))
    .limit(1);

  if (existing) {
    return existing.id;
  }

  const res = await auth.api.signUpEmail({
    body: {
      name: params.name,
      email: params.email,
      username: params.username,
      password: params.password,
    },
  });

  return res.user.id;
}

async function seed() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_SEED !== "true"
  ) {
    console.error(
      "Refusing to run seed in production without ALLOW_PROD_SEED=true."
    );
    process.exit(1);
  }

  console.log("Seeding NEURAL database...");

  const satoId = await ensureDemoUser({
    name: "Dr. A. Sato",
    email: "sato@neural.lab",
    username: "sato",
    password: "password123",
  });

  const linId = await ensureDemoUser({
    name: "K. Lin",
    email: "lin@neural.lab",
    username: "lin",
    password: "password123",
  });

  await db
    .insert(workspaces)
    .values({
      id: WORKSPACE_ID,
      name: "Sparse Circuits Study",
      code: "SPARSE CIRCUITS",
      description:
        "Mechanistic interpretability study isolating monosemantic attention circuits in Pythia-410M using L1-regularized sparse autoencoders.",
      createdByUserId: satoId,
    })
    .onConflictDoNothing();

  await db
    .insert(workspaceMembers)
    .values([
      {
        id: "wm-sato",
        workspaceId: WORKSPACE_ID,
        userId: satoId,
        role: "LEAD",
      },
      {
        id: "wm-lin",
        workspaceId: WORKSPACE_ID,
        userId: linId,
        role: "RESEARCHER",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(workspaceInvites)
    .values({
      id: "inv-demo-link",
      workspaceId: WORKSPACE_ID,
      invitedByUserId: satoId,
      invitedUserId: null,
      token: "sparse-circuits-2026",
      defaultRole: "RESEARCHER",
      allowRoleSelection: true,
      status: "pending",
      expiresAt: "2027-12-31T23:59:59.000Z",
    })
    .onConflictDoNothing();

  await db
    .insert(milestones)
    .values([
      {
        id: "ms-01",
        workspaceId: WORKSPACE_ID,
        title: "Collect Pile-10k activation cache (Layers 4-8)",
        completed: true,
        order: 1,
      },
      {
        id: "ms-02",
        workspaceId: WORKSPACE_ID,
        title: "Train baseline 8x-expansion sparse autoencoder",
        completed: true,
        order: 2,
      },
      {
        id: "ms-03",
        workspaceId: WORKSPACE_ID,
        title: "Validate KL-divergence budget (< 0.03 nats)",
        completed: true,
        order: 3,
      },
      {
        id: "ms-04",
        workspaceId: WORKSPACE_ID,
        title: "Map IOI induction heads to SAE latents",
        completed: true,
        order: 4,
      },
      {
        id: "ms-05",
        workspaceId: WORKSPACE_ID,
        title: "Layer-6 ablation benchmark across 500 prompts",
        completed: false,
        order: 5,
      },
      {
        id: "ms-06",
        workspaceId: WORKSPACE_ID,
        title: "Cross-layer feature splitting audit",
        completed: false,
        order: 6,
      },
      {
        id: "ms-07",
        workspaceId: WORKSPACE_ID,
        title: "Compile camera-ready circuit appendix & BibTeX",
        completed: false,
        order: 7,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(tasks)
    .values([
      {
        id: "task-104",
        code: "NR-104",
        workspaceId: WORKSPACE_ID,
        title: "Verify L1 sparsity penalty on Layer 6 attention heads",
        description:
          "Compare lambda=1e-3 vs 3e-3 on dead-latent ratio and L0 sparsity.",
        status: "review",
        priority: "high",
        assigneeUserId: satoId,
        assigneeName: "Dr. A. Sato",
        assigneeInitials: "AS",
        order: 1,
      },
      {
        id: "task-108",
        code: "NR-108",
        workspaceId: WORKSPACE_ID,
        title: "Run SAE feature-splitting ablation on Pythia-410M",
        description:
          "Measure feature absorption across dictionary sizes 16k and 32k.",
        status: "in_progress",
        priority: "high",
        assigneeUserId: linId,
        assigneeName: "K. Lin",
        assigneeInitials: "KL",
        order: 2,
      },
      {
        id: "task-112",
        code: "NR-112",
        workspaceId: WORKSPACE_ID,
        title: "Link monosemanticity circuit paper to Hypothesis H-01",
        description:
          "Annotate dictionary learning assumptions in the Neural Graph.",
        status: "in_progress",
        priority: "medium",
        assigneeUserId: linId,
        assigneeName: "K. Lin",
        assigneeInitials: "KL",
        order: 3,
      },
      {
        id: "task-115",
        code: "NR-115",
        workspaceId: WORKSPACE_ID,
        title: "Export KaTeX derivation of KL-regularized sparse loss",
        description:
          "Finalize LaTeX notation for Jacobian penalty term in Lab Notes.",
        status: "done",
        priority: "medium",
        assigneeUserId: satoId,
        assigneeName: "Dr. A. Sato",
        assigneeInitials: "AS",
        order: 4,
      },
      {
        id: "task-118",
        code: "NR-118",
        workspaceId: WORKSPACE_ID,
        title: "Audit dead-neuron resampling schedule at step 25k",
        description:
          "Ensure ghost-gradient resampling does not spike reconstruction MSE.",
        status: "backlog",
        priority: "low",
        assigneeUserId: linId,
        assigneeName: "K. Lin",
        assigneeInitials: "KL",
        order: 5,
      },
      {
        id: "task-121",
        code: "NR-121",
        workspaceId: WORKSPACE_ID,
        title: "Benchmark residual stream patching on IOI subset",
        description:
          "Compute logit-difference recovery when clamping top-12 SAE features.",
        status: "review",
        priority: "high",
        assigneeUserId: satoId,
        assigneeName: "Dr. A. Sato",
        assigneeInitials: "AS",
        order: 6,
      },
      {
        id: "task-124",
        code: "NR-124",
        workspaceId: WORKSPACE_ID,
        title: "Normalize Pile-10k activation shards to float16",
        description:
          "Reduce disk footprint of cached MLP outputs before sweep.",
        status: "done",
        priority: "low",
        assigneeUserId: linId,
        assigneeName: "K. Lin",
        assigneeInitials: "KL",
        order: 7,
      },
      {
        id: "task-127",
        code: "NR-127",
        workspaceId: WORKSPACE_ID,
        title: "Draft reproducibility checklist for arXiv submission",
        description:
          "Include seed, learning-rate warmup, and hardware specs.",
        status: "backlog",
        priority: "medium",
        assigneeUserId: satoId,
        assigneeName: "Dr. A. Sato",
        assigneeInitials: "AS",
        order: 8,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(references)
    .values([
      {
        id: "ref-01",
        workspaceId: WORKSPACE_ID,
        title: "Towards Monosemanticity: Decomposing Language Models With Dictionary Learning",
        authors: "Bricken, T., Templeton, A., Batson, J., Chen, B., Jermyn, A., Conerly, T., Turner, N., Anil, C., Denison, C., Askell, A., et al.",
        year: 2023,
        sourceUrl: "https://transformer-circuits.pub/2023/monosemantic-features",
        doi: "10.48550/arXiv.2309.08600",
        abstract:
          "Demonstrates that sparse autoencoders can extract interpretable, monosemantic features from transformer MLP activations.",
        tags: JSON.stringify(["SAE", "monosemanticity", "dictionary-learning"]),
        bibtex: `@article{bricken2023monosemanticity,
  title={Towards Monosemanticity: Decomposing Language Models With Dictionary Learning},
  author={Bricken, Trenton and Templeton, Adly and Batson, Joshua and others},
  journal={Transformer Circuits Thread},
  year={2023}
}`,
      },
      {
        id: "ref-02",
        workspaceId: WORKSPACE_ID,
        title: "Toy Models of Superposition",
        authors: "Elhage, N., Hume, T., Olsson, C., Schiefer, N., Henighan, T., Kravec, S., Hatfield-Dodds, Z., Lasenby, R., Drain, D., Chen, C., et al.",
        year: 2022,
        sourceUrl: "https://arxiv.org/abs/2209.10652",
        doi: "10.48550/arXiv.2209.10652",
        abstract:
          "Explains how neural networks represent more features than dimensions via geometric superposition under sparsity.",
        tags: JSON.stringify(["superposition", "theory", "sparsity"]),
        bibtex: `@article{elhage2022toy,
  title={Toy Models of Superposition},
  author={Elhage, Nelson and Hume, Tristan and Olsson, Catherine and others},
  journal={arXiv preprint arXiv:2209.10652},
  year={2022}
}`,
      },
      {
        id: "ref-03",
        workspaceId: WORKSPACE_ID,
        title: "Sparse Autoencoders Find Highly Interpretable Features in Language Models",
        authors: "Cunningham, H., Ewart, A., Riggs, L., Huben, R., & Sharkey, L.",
        year: 2023,
        sourceUrl: "https://arxiv.org/abs/2309.08600",
        doi: "10.48550/arXiv.2309.08600",
        abstract:
          "Applies sparse dictionary learning to open-weights language models including Pythia, showing causal circuit localization.",
        tags: JSON.stringify(["pythia", "autoencoder", "circuits"]),
        bibtex: `@article{cunningham2023sparse,
  title={Sparse Autoencoders Find Highly Interpretable Features in Language Models},
  author={Cunningham, Hoagy and Ewart, Aidan and Riggs, Logan and Huben, Robert and Sharkey, Lee},
  journal={arXiv preprint arXiv:2309.08600},
  year={2023}
}`,
      },
      {
        id: "ref-04",
        workspaceId: WORKSPACE_ID,
        title: "Interpretability in the Wild: a Circuit for Indirect Object Identification in GPT-2 small",
        authors: "Wang, K., Variengien, A., Conmy, A., Shlegeris, B., & Steinhardt, J.",
        year: 2022,
        sourceUrl: "https://arxiv.org/abs/2211.00593",
        doi: "10.48550/arXiv.2211.00593",
        abstract:
          "Identifies a 26-head circuit responsible for Indirect Object Identification (IOI) using path patching.",
        tags: JSON.stringify(["IOI", "path-patching", "benchmark"]),
        bibtex: `@article{wang2022interpretability,
  title={Interpretability in the Wild: a Circuit for Indirect Object Identification in GPT-2 small},
  author={Wang, Kevin and Variengien, Alexandre and Conmy, Arthur and Shlegeris, Buck and Steinhardt, Jacob},
  journal={arXiv preprint arXiv:2211.00593},
  year={2022}
}`,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(notes)
    .values([
      {
        id: "note-01",
        workspaceId: WORKSPACE_ID,
        title: "KL-Regularized Sparse Autoencoder Objective",
        content: `# KL-Regularized SAE Objective

We train an overcomplete dictionary $\\mathbf{W}_{\\text{enc}} \\in \\mathbb{R}^{d_{\\text{dict}} \\times d_{\\text{model}}}$ on Layer-6 residual activations $\\mathbf{x} \\in \\mathbb{R}^{d_{\\text{model}}}$:

$$
\\mathcal{L}(\\mathbf{x}) = \\|\\mathbf{x} - \\hat{\\mathbf{x}}\\|_2^2 + \\lambda \\|\\mathbf{z}\\|_1 + \\beta \\, D_{\\text{KL}}\\big(p_{\\theta}(\\cdot \\mid \\mathbf{x}) \\parallel p_{\\theta}(\\cdot \\mid \\hat{\\mathbf{x}})\\big)
$$

- Target sparsity: $L_0 \\approx 42$ active latents per token.
- Reference: @ref-01 and task @NR-115.`,
      },
      {
        id: "note-02",
        workspaceId: WORKSPACE_ID,
        title: "Layer-6 Ablation Protocol (Pythia-410M)",
        content: `# Layer-6 Ablation Protocol

1. Cache activations over 10,000 Pile sequences using @ref-03 normalization.
2. Clamp top-$k$ IOI latents identified via @ref-04 path patching.
3. Verify logit-difference recovery $\\Delta \\text{LD} \\ge 0.85$ before closing @NR-104.`,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(graphNodes)
    .values([
      {
        id: "node-h01",
        workspaceId: WORKSPACE_ID,
        type: "hypothesis",
        label: "L1 Head Sparsity Hypothesis",
        refId: "task-104",
        posX: 290,
        posY: 108,
        isActive: true,
      },
      {
        id: "node-p04",
        workspaceId: WORKSPACE_ID,
        type: "paper",
        label: "Toy Models of Superposition",
        refId: "ref-02",
        posX: 150,
        posY: 108,
        isActive: false,
      },
      {
        id: "node-p09",
        workspaceId: WORKSPACE_ID,
        type: "paper",
        label: "Towards Monosemanticity",
        refId: "ref-01",
        posX: 430,
        posY: 74,
        isActive: false,
      },
      {
        id: "node-d02",
        workspaceId: WORKSPACE_ID,
        type: "dataset",
        label: "Pile-10k Activation Cache",
        refId: null,
        posX: 98,
        posY: 164,
        isActive: false,
      },
      {
        id: "node-t108",
        workspaceId: WORKSPACE_ID,
        type: "task",
        label: "SAE Feature-Splitting Ablation",
        refId: "task-108",
        posX: 318,
        posY: 172,
        isActive: false,
      },
      {
        id: "node-t121",
        workspaceId: WORKSPACE_ID,
        type: "task",
        label: "IOI Residual Stream Patching",
        refId: "task-121",
        posX: 435,
        posY: 158,
        isActive: false,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(graphEdges)
    .values([
      {
        id: "edge-01",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-p04",
        targetNodeId: "node-h01",
        label: "motivates",
      },
      {
        id: "edge-02",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-p09",
        targetNodeId: "node-h01",
        label: "supports",
      },
      {
        id: "edge-03",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-d02",
        targetNodeId: "node-h01",
        label: "feeds",
      },
      {
        id: "edge-04",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-h01",
        targetNodeId: "node-t108",
        label: "tested by",
      },
      {
        id: "edge-05",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-h01",
        targetNodeId: "node-t121",
        label: "validates",
      },
      {
        id: "edge-06",
        workspaceId: WORKSPACE_ID,
        sourceNodeId: "node-t108",
        targetNodeId: "node-t121",
        label: "informs",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(comments)
    .values([
      {
        id: "cmt-01",
        workspaceId: WORKSPACE_ID,
        taskId: "task-104",
        authorUserId: satoId,
        authorName: "Dr. A. Sato",
        authorRole: "LEAD",
        body: "Verify the L1 sparsity penalty on Layer 6 attention heads before linking the new dataset node.",
        createdAt: "2026-12-01 09:42:00",
      },
      {
        id: "cmt-02",
        workspaceId: WORKSPACE_ID,
        taskId: "task-108",
        authorUserId: linId,
        authorName: "K. Lin",
        authorRole: "RESEARCHER",
        body: "Running the Pythia-410M ablation sweep now — will attach the KaTeX derivation to NR-115.",
        createdAt: "2026-12-01 09:48:00",
      },
      {
        id: "cmt-03",
        workspaceId: WORKSPACE_ID,
        taskId: "task-121",
        authorUserId: linId,
        authorName: "K. Lin",
        authorRole: "RESEARCHER",
        body: "Confirmed KL divergence stays under 0.03 nats across all sparse heads.",
        createdAt: "2026-12-01 10:04:00",
      },
      {
        id: "cmt-04",
        workspaceId: WORKSPACE_ID,
        taskId: "task-115",
        authorUserId: satoId,
        authorName: "Dr. A. Sato",
        authorRole: "LEAD",
        body: "Jacobian penalty notation in Lab Notes looks clean. Ready for appendix export.",
        createdAt: "2026-12-01 10:19:00",
      },
    ])
    .onConflictDoNothing();

  console.log("Seed complete. Demo accounts: @sato (LEAD) & @lin (RESEARCHER), password: password123");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
