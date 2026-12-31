const count = ['no certificates', 'one certificate', 'two certificates', 'three certificates', 'four certificates']

// They hang at the canteen, as a menu. title: in full; dish: how it stands on the board, in
// large lines, with side below it in small ones; fact: where a menu has the price. A further one appears on the board and in the panel as soon as it stands here.
const certificates = [
  {
    title: 'Oracle Certified Foundations Associate, Agentic AI',
    dish: ['Oracle Agentic AI', 'Foundations'],
    from: 'Oracle University',
    maker: 'Oracle',
    fact: 'Jul 2026',
    when: 'July 2026',
    href: 'https://catalog-education.oracle.com/ords/certview/sharebadge?id=36272238E3F271132AD49AEBCB531CB4C8A22363CE3D1F90FE3F0DC62070AF4B',
  },
  {
    title: 'Complete Agentic AI Bootcamp With LangGraph and Langchain',
    dish: ['Complete Agentic AI', 'Bootcamp'],
    side: 'With LangGraph and Langchain',
    from: 'Udemy, Krish Naik',
    maker: 'Udemy, Krish Naik',
    fact: '45.5 h',
    when: 'December 2026, 45.5 hours',
    href: 'https://ude.my/UC-086555d4-8f62-4ee1-a41f-5ba0822d3f72',
  },
]
const leetcode = { label: 'LeetCode', icon: 'code', href: 'https://leetcode.com/u/AuiRd4TANd/' }
// Hangs below the certificates
const practice = {
  title: '200+ DSA problems solved',
  dish: ['DSA Problems'],
  side: 'On LeetCode and GeeksforGeeks',
  from: 'LeetCode and GeeksforGeeks',
  maker: 'LeetCode 50 and 100 Days Badges',
  fact: '200+',
  when: '50 and 100 Days Badges, 2026',
  href: leetcode.href,
  link: 'LeetCode profile',
}

const github = { label: 'GitHub', icon: 'github', href: 'https://github.com/Shubhamshukla2611' }
const linkedin = { label: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/in/shubham-shukla-7839b1325/' }
// Leave the address empty and the résumé's buttons are gone.
const resume = { label: 'Download résumé', icon: 'download', href: '/resume/Shubham-Shukla-AI-Engineer.pdf', download: true }

// Everything a visitor reads about you lives here.
export const profile = {
  name: 'Shubham Shukla',
  role: 'AI Engineer',
  campus: 'USICT · GGSIPU · New Delhi',

  // The professional summary of the résumé
  about: {
    title: 'About me',
    paragraphs: [
      'AI Engineer and B.Tech IT undergraduate with hands-on experience in building LLM, RAG, agentic AI, deep learning and computer vision systems.',
      'I work with Python, PyTorch, Transformers, Hugging Face, LoRA/PEFT, LangChain, LangGraph and vector databases: from fine-tuning models and evaluating retrieval to tool-using agents and production deployment.',
      'I have delivered production software as an intern at I4C, Ministry of Home Affairs, and I can also build the backend and the app around a model.',
    ],
    facts: [
      ['Focus', 'Generative AI, LLMs, RAG, AI agents, computer vision'],
      ['Experience', 'App Development Intern at IFSO Special Cell (I4C), Ministry of Home Affairs, Jan to Mar 2026'],
      ['Education', 'B.Tech in Information Technology, USICT, GGSIPU, 2024 to 2028. CGPA 8.19'],
      ['Certified', 'Oracle Certified Foundations Associate, Agentic AI'],
      ['Based in', 'New Delhi, India'],
    ],
    links: [resume, github, linkedin, leetcode],
  },

  skills: {
    title: 'Technical skills',
    // The board beside the Secretariat: six in each column
    board: [
      { name: 'GenAI & Agents', items: ['LLMs', 'Agentic AI', 'LangChain', 'LangGraph', 'Tool calling', 'Prompt engineering'] },
      { name: 'ML & RAG', items: ['PyTorch', 'Transformers', 'LoRA / PEFT', 'YOLOv8', 'RAG pipelines', 'Vector search'] },
      { name: 'Build & Ship', items: ['Python', 'FastAPI', 'Node.js', 'React', 'SQL', 'Docker'] },
    ],
    groups: [
      { name: 'Generative AI', items: ['LLMs', 'Agentic AI', 'AI agents', 'Transformers', 'NLP', 'Prompt engineering', 'Tool calling', 'Function calling', 'LLM integration'] },
      { name: 'Machine learning', items: ['Deep learning', 'PyTorch', 'Hugging Face', 'LoRA', 'PEFT', 'Fine-tuning', 'Model evaluation', 'Computer vision', 'YOLOv8'] },
      { name: 'RAG and retrieval', items: ['RAG pipelines', 'ChromaDB', 'FAISS', 'MiniLM embeddings', 'Vector search', 'Semantic search', 'Cosine similarity', 'Retrieval evaluation', 'Anti-hallucination'] },
      { name: 'Programming', items: ['Python', 'C', 'C++', 'TypeScript', 'JavaScript', 'SQL'] },
      { name: 'Frameworks', items: ['LangChain', 'LangGraph', 'FastAPI', 'Flask', 'Node.js', 'REST APIs', 'React', 'React Native', 'Tailwind CSS'] },
      { name: 'Security', items: ['JWT authentication', 'Role-based access control', 'API security', 'Prompt-injection defences'] },
      { name: 'Tools and data', items: ['Docker', 'Git', 'GitHub', 'Jupyter Notebook', 'VS Code', 'Railway', 'Vercel', 'Firebase', 'MySQL', 'Raspberry Pi'] },
    ],
  },

  // kind: what sort of project it is. does, built, result: one sentence each, for the board beside the path (at most two
  // lines there, about 95 letters) and the top of the details. did: the whole story, for the details.
  // stack: the most important first, as the board shows only what fits in one line.
  // banner: how the name stands on the pennants along the main path, one or two lines
  projects: {
    title: 'Projects',
    entries: [
      {
        title: 'Shubham AI',
        kind: 'RAG and agentic voice assistant',
        banner: ['SHUBHAM AI'],
        does: 'Answers questions from its documents only, and schedules interviews through a voice agent.',
        built: 'RAG pipeline on FastAPI and ChromaDB, and a voice agent linked to Google Calendar.',
        result: 'Zero fabricated claims across 7 verified test scenarios. Deployed to production.',
        did: [
          'Built the retrieval with document chunking, 384-dimensional MiniLM embeddings and vector similarity search, so that answers stay grounded in the sources.',
          'Ran controlled retrieval experiments with cosine-similarity thresholds, retrieval-only prompts and prompt-injection defences.',
          'Integrated a voice agent with Vapi and Twilio, and connected Google Calendar through custom functions: it schedules the interview and creates the meeting link.',
          'Containerised the backend with Docker and deployed it with health-checked orchestration.',
        ],
        stack: ['Python', 'FastAPI', 'LangChain', 'LangGraph', 'ChromaDB', 'MiniLM', 'Groq / LLaMA', 'Vapi', 'Twilio', 'React', 'Docker'],
        links: [{ label: 'Live demo', icon: 'arrow', href: 'https://shubham-ai-omega.vercel.app/' }],
      },
      {
        title: 'NavDrishti',
        kind: 'Edge AI computer vision system',
        banner: ['NAVDRISHTI'],
        does: 'Detects objects, road crossings, currency and potholes in real time, and gives audio feedback.',
        built: 'YOLOv8 and PyTorch pipeline with several models joined by FastAPI and ZeroMQ.',
        result: 'Sub-second inference on a Raspberry Pi 4, using only its CPU.',
        did: [
          'Built a real-time computer vision pipeline with YOLOv8 and PyTorch for a device with very limited resources.',
          'Designed a distributed multi-model architecture with FastAPI, ZeroMQ and WebSockets: object detection, road-crossing detection, currency recognition and pothole detection.',
          'Optimised inference for edge hardware, and combined contextual reasoning with real-time audio feedback for use in the field.',
        ],
        stack: ['Python', 'PyTorch', 'YOLOv8', 'Raspberry Pi', 'FastAPI', 'ZeroMQ', 'WebSockets'],
        // Give the address of the repository here and the button appears.
        links: [{ label: 'Source code', icon: 'github', href: '' }],
      },
      {
        title: 'Visitor Management System',
        kind: 'Government access control platform',
        banner: ['VISITOR', 'MANAGEMENT'],
        does: 'Handles visitor onboarding, approvals and facility access for a law-enforcement unit.',
        built: 'React Native app and Node.js backend, secured with JWT login and role-based access control.',
        result: 'Delivered as a live Android app for operational use at IFSO Special Cell (I4C).',
        did: [
          'Architected the full-stack platform: visitor onboarding, approval workflows and facility access tracking.',
          'Implemented JWT authentication and role-based access control across the backend APIs, so that each role sees only the visitor data it may see.',
          'Diagnosed critical API vulnerabilities and JSON parsing failures, which made a secure deployment possible under strict compliance timelines.',
        ],
        stack: ['React Native', 'Node.js', 'REST APIs', 'JWT', 'RBAC'],
        links: [],
      },
      {
        title: 'IMDX',
        kind: 'Website of the India Mobility Data Exchange',
        banner: ['IMDX'],
        does: 'Presents a data exchange for vehicles, batteries, charging, fleets and urban transport.',
        built: 'Responsive site with use-case sections, detail modals and scroll-linked animations.',
        result: 'Live on desktop, tablet and mobile, with keyboard access and reduced-motion support.',
        did: [
          'Built the responsive navigation, the mobility use-case sections, detail modals and contact interfaces.',
          'Implemented scroll-linked animations with a video poster fallback and support for reduced motion.',
          'Made the dialogs accessible: they work with the keyboard and close with Escape.',
        ],
        stack: ['React 19', 'TypeScript', 'Vite', 'Tailwind CSS 4', 'Motion'],
        links: [{ label: 'Live demo', icon: 'arrow', href: 'https://imdx1.vercel.app/' }],
      },
    ],
  },

  journey: {
    title: 'Experience and education',
    entries: [
      {
        what: 'App Development Intern',
        where: 'IFSO Special Cell (I4C), Ministry of Home Affairs (on site)',
        when: 'Jan 2026 to Mar 2026',
        did: [
          'Engineered and deployed a production-grade visitor management system for a Government of India law-enforcement unit: onboarding, approval workflows and facility access tracking.',
          'Implemented JWT authentication and role-based access control across the backend services to protect sensitive visitor records.',
          'Diagnosed critical API vulnerabilities and JSON parsing failures, which improved reliability and enabled a secure deployment under strict compliance timelines.',
          'Worked with ministry stakeholders to understand requirements, and delivered a live Android application for operational use.',
        ],
      },
      {
        what: 'B.Tech in Information Technology',
        where: 'University School of Information, Communication & Technology (USICT), GGSIPU',
        when: 'Aug 2024 to Jul 2028',
        note: 'CGPA 8.19',
        did: [],
      },
      {
        what: 'Higher Secondary Education',
        where: 'Sardar Patel Public Sr. Sec. School, Delhi',
        when: 'Apr 2021 to Apr 2023',
        note: '76.6%',
        did: [],
      },
    ],
  },

  learning: {
    title: "What I'm learning",
    paragraphs: [
      "Right now I'm going deeper into Agentic AI: tool-using agents built with LangGraph and LangChain.",
      'I back it with certified courses from Oracle University and Udemy, and with projects of my own.',
    ],
    onward: 'See the certificates at the canteen',
  },

  canteen: {
    title: 'Certificates and achievements',
    menu: [...certificates, practice],
  },

  beyond: {
    title: 'Interests',
    items: [
      { what: 'AI agents and voice assistants', body: 'Agents that use tools to finish a task, like booking an interview.' },
      { what: 'Edge AI and computer vision', body: 'Real-time models on small hardware such as a Raspberry Pi.' },
      { what: '3D on the web', body: 'Interactive experiences, like the campus you are walking through.' },
    ],
  },

  contact: {
    title: 'Get in touch',
    headline: ["Let's build something", 'intelligent'],
    line: 'Hiring for an AI role, or have an idea worth building? Write to me.',
    email: 'shubhamshu382@gmail.com',
    resume,
    links: [github, linkedin, leetcode],
  },

  // What the guide says on the way, and the buttons below it
  guide: {
    welcome: { line: "Namaste, I'm Shubham. Come in, I'll show you around." },
    map: { line: "That's the whole campus. Come, let's walk." },
    about: { line: "I'm an AI Engineer. This is my profile, in short.", button: 'Full profile' },
    skills: { line: 'These are the tools I work with.', button: 'See all skills' },
    // of, item: which details the button opens, if they are not named like the stop
    projects: { line: 'Now my projects. First, my RAG and voice assistant.', button: 'Full details' },
    'projects-2': { line: 'NavDrishti is real-time computer vision on a Raspberry Pi.', button: 'Full details', of: 'projects', item: 1 },
    'projects-3': { line: 'This one I built for a government unit, and it went live.', button: 'Full details', of: 'projects', item: 2 },
    'projects-4': { line: 'And IMDX, a website for mobility data.', button: 'Full details', of: 'projects', item: 3 },
    journey: { line: 'My internship, and my degree here at this university.', button: 'Full details' },
    learning: { line: "Right now I'm going deeper into Agentic AI.", button: 'Read more' },
    canteen: {
      line: `Today's special: ${count[certificates.length]} and 200+ DSA problems.`,
      button: 'See the menu',
    },
    beyond: {
      line: 'And these are the things I enjoy building most.',
      button: 'Read more',
    },
    goodbye: { line: "Thanks for walking with me. Now let's see it all from above." },
  },
}

const { entries } = profile.projects

// What stands on the boards along the way (see scene/places/boards.js). over: small letters above the title; kind: a line
// below it; text; points: a word and a sentence about it; facts: up to three, side by side; tools: as many as fit in one
// line; rows: one below the other, instead of text
profile.boards = {
  about: {
    over: 'About me',
    title: 'AI Engineer',
    text: 'B.Tech IT undergraduate building LLM, RAG, agentic AI, deep learning and computer vision systems, from fine-tuning and retrieval evaluation to production.',
    facts: [
      ['Experience', 'Intern at I4C, Ministry of Home Affairs'],
      ['Education', 'B.Tech IT, GGSIPU, CGPA 8.19'],
      ['Certified', 'Oracle Agentic AI Foundations'],
    ],
    tools: ['Python', 'PyTorch', 'Transformers', 'LoRA / PEFT', 'LangChain', 'LangGraph'],
  },
  ...Object.fromEntries(entries.map(({ title, kind, does, built, result, stack }, i) => [
    i ? `projects-${i + 1}` : 'projects',
    { over: `Project ${i + 1} of ${entries.length}`, title, kind, points: [['What it does', does], ['What I built', built], ['Result', result]], tools: stack },
  ])),
  journey: {
    over: 'Work and education',
    title: 'Experience',
    rows: [
      { what: 'App Development Intern', when: 'Jan to Mar 2026', more: 'IFSO Special Cell (I4C), Ministry of Home Affairs. Built and deployed a production-grade visitor management system: onboarding, approvals and access tracking, secured with JWT and role-based access. Delivered as a live Android app.' },
      { what: 'B.Tech, Information Technology', when: '2024 to 2028', more: 'USICT, GGSIPU. CGPA 8.19' },
    ],
  },
  learning: {
    over: 'Learning now',
    title: 'Agentic AI',
    text: 'Going deeper into tool-using AI agents, built with LangGraph and LangChain.',
    facts: [
      ['Oracle', 'Certified Foundations Associate in Agentic AI, July 2026'],
      ['Udemy', 'Complete Agentic AI Bootcamp, 45.5 hours, December 2026'],
    ],
    tools: ['AI agents', 'LangGraph', 'LangChain', 'Tool calling', 'RAG'],
  },
  beyond: {
    over: 'Interests',
    title: 'What I enjoy building',
    rows: profile.beyond.items.map(({ what, body }) => ({ what, more: body })),
  },
}
