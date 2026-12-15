export const TOPICS = {
  networking: 'Networking',
  security: 'Security',
  databases: 'Databases',
  'distributed-systems': 'Distributed systems',
  'api-design': 'API design',
  frontend: 'Frontend',
  mobile: 'Mobile',
  testing: 'Testing',
  devops: 'DevOps & delivery',
  'operating-systems': 'Operating systems',
  'software-design': 'Software design',
  'ai-engineering': 'AI engineering',
  'developer-tooling': 'Developer tooling',
} as const;
export type TopicId = keyof typeof TOPICS;
