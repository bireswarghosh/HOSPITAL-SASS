# Appstromed SAAS

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string for Prisma. |
| `SESSION_SECRET` | yes | Signs the `session` cookie (HS256). |
| `JWT_SECRET` | yes | Signs legacy and 2FA temp tokens. |
| `APP_URL` | yes | Absolute base URL used in emailed links and share URLs. |
| `WHATSAPP_SEND_ENABLED` | no | **Off unless set to `true`.** Gates every outbound WhatsApp message: the Testing Center at `/whatsapp-settings`, plus the case, test-estimate, and OT-billing send endpoints. A send is an irreversible message to a real handset, so while it is off those routes answer `503` with code `WHATSAPP_DISABLED`. |

The WhatsApp gateway itself is not configured through the environment. Connection details, credentials, and message templates are stored in the database and managed from the **WhatsApp API Settings** screen (`/whatsapp-settings`), which requires the `userManagement` permission. Secrets are write-only there: the API returns only whether each one is configured plus its last four characters, so they can never be read back out of the browser.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
