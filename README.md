# CRM frontend

Started as a copy of `CRM/crm-design-v3`. The **Agent** side panel is live: panel → backend → agent.
The **Leads** page is live too: it reads the leads saved in Supabase, through the backend.
The other pages are still the design with invented people.

With the agent (port 8001) and the backend (port 8000) running:

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173. Set `BACKEND_URL` if the backend runs elsewhere.
There is no login yet, so don't put this online.
