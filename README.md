# REM lead management

Frontend demo for REM (Real Estate Matchmaker): a property website with a chatbot, and a WhatsApp-style admin panel that turns those chats into leads.

The listings, prices, and leads are sample data.

There is no backend yet. The widget and admin panel share state through `localStorage` and `BroadcastChannel`, so they stay in sync across tabs of the same browser and origin.

## Run

```bash
npm install
npm run dev
```

- Website with the chat widget: [http://localhost:5173](http://localhost:5173)
- Admin inbox: [http://localhost:5173/admin](http://localhost:5173/admin)

Open both in two tabs. Send a message on the website and watch it appear in admin.

## What to try

1. On the website, open the bottom-right chat, start a conversation, and ask for a home, prices, or a site visit.
2. Watch the live step tracker and the second-by-second timer.
3. In admin, open the new chat. If the bot is handling it, the message box stays locked until you click **Interrupt and take over**.
4. The customer widget then shows that a teammate joined.
5. Use **Hand back to bot** to return control.
6. Update lead stage, notes, and follow-up in the right-hand panel.
7. Share a file or screenshot from the widget, react with emoji, and reply to a specific message.
8. In admin, use canned replies, assign a teammate, add tags, or send an internal whisper.

## Standalone widget file

```bash
npm run build:widget
```

That writes `dist/widget/chat-widget.js`. The intended install snippet is:

```html
<script src="https://your-domain.com/chat-widget.js" data-company="rem" async></script>
```

The widget uses Shadow DOM so host-page CSS and widget CSS do not clash.

## Pages

- `/` REM property website
- `/admin` inbox, takeover, lead panel
- `/admin/today` follow-ups that are overdue, due today, upcoming, or missing
- `/admin/leads` all leads: search, filters, bulk actions, add a lead by hand
- `/admin/dashboard` pipeline and chat stats
- `/admin/customize` colors, greeting, and install snippet

Reset demo data from the admin sidebar.
