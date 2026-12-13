export const bio = "~10 years building software as a service, as a service ;)";
export const linkedIn = "https://www.linkedin.com/in/meio/";

interface PublicRole {
  dates: string;
  title: string;
  company: string;
  outcome: string;
}

export const rolesPendingConfirmation: PublicRole[] = [];

interface Project {
  title: string;
  description: string;
  spotlight?: string;
  tags: string[];
}

export const PROJECTS: Project[] = [
  {
    title: "AI Business Intelligence Platform",
    spotlight: "I led the work on AI integrations, knowledge graphs and meeting data for an executive team.",
    description:
      "Led architecture and development of AI-driven integrations, knowledge graph modeling, and meeting ingestion pipelines for an executive-facing startup.",
    tags: ["Python", "Neo4j", "OpenAI", "Auth0", "AWS", "Prompt Engineering"],
  },
  {
    title: "Same-Day Delivery Platform",
    spotlight: "I designed backend services for a parcel delivery platform operating in two countries.",
    description:
      "Core backend developer on a parcel delivery PaaS operating across two countries. Owned architecture for multiple business-critical services.",
    tags: [
      "TypeScript",
      "Express",
      ".NET",
      "AWS Lambda",
      "DynamoDB",
      "SQS/SNS",
      "Terraform",
      "Serverless",
      "React",
    ],
  },
  {
    title: "Agency Work — Logistics, Education, B2B SaaS",
    description:
      "Full stack delivery across multiple client engagements spanning backend systems, client-facing dashboards, and cloud deployments.",
    tags: ["Node.js", "TypeScript", "Django", "Laravel", ".NET", "C#"],
  },
  {
    title: "Indie Game Development Journey",
    description: "Currently exploring. More details soon.",
    tags: ["Godot", "Blender", "GDScript"],
  },
];
