# ncr-frontend

- **Next.js (with TypeScript)** – For dynamically updating NCR virtual machines and containers.  
- **Tailwind CSS** – Makes CSS styling easier.  
- **ShadCN** – Prebuilt custom UI components.  
- **Keycloak** – Handles user authentication securely.  
- **React Query** – Manages state with the PostgreSQL database.  
- **Axios** – Fetches and updates data from the FastAPI backend.  

## Getting Started

Commands: 

Dependency installations:

Install node.js and npm:
sudo apt update
sudo apt install nodejs npm

Check versions: 
node -v
npm -v

Create the project(already done):
npx create-next-app@latest . --typescript --tailwind --eslint --app

Install axios, react query, and keycloak:
npm install @tanstack/react-query axios keycloak-js

Install shadcn: 
npm install shadcn-ui

To view the website locally:
Open terminal in vscode, click "Ports" tab, click "Add Port", enter "3000" under port and hit enter. When "npm run dev" is run, you will be able to view it on your local machine.

Inititalize ShadCN and Tailwind:
npx shadcn-ui@latest init
npm install @radix-ui/react-slot class-variance-authority clsx tailwind-merge lucide-react
npx @shadcn/ui add button

npm install -D tailwindcss postcss autoprefixer tailwindcss-animate