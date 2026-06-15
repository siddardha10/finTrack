# 💰 FinTrack — Personal Loan Management System

> A modern, full-featured web application for tracking personal loans, payments, interest, and borrower records — with real-time sync, push notifications, and detailed reports.

![FinTrack Dashboard](https://img.shields.io/badge/status-active-brightgreen)
![React](https://img.shields.io/badge/React-18-blue?logo=react)
![Firebase](https://img.shields.io/badge/Firebase-Firestore-orange?logo=firebase)
![Vite](https://img.shields.io/badge/Vite-5-purple?logo=vite)
![License](https://img.shields.io/badge/license-MIT-green)

---

## ✨ Features

| Feature | Description |
|---|---|
| 👥 **Borrower Management** | Add, edit, and track borrowers with full loan details |
| 💳 **Payment Recording** | Log payments (interest, principal, split, EMI, advance) |
| 📊 **Interest Types** | Simple, Compound, and EMI loan types with auto-calculations |
| 📅 **Monthly Collections** | Visual billing cycle tracker with per-cycle payment status |
| ⚠️ **Penalty Tracking** | Add and manage late payment penalties |
| 📈 **Reports & Analytics** | Detailed financial summaries and PDF export |
| 🔔 **Push Notifications** | Payment due/overdue reminders via OneSignal |
| 🌙 **Dark / Light Mode** | Fully themeable UI |
| 🔐 **Google Auth** | Secure sign-in with Firebase Authentication |
| 📱 **Responsive Design** | Works on desktop, tablet, and mobile |

---

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS
- **Database:** Cloud Firestore (Firebase)
- **Auth:** Firebase Authentication (Google OAuth)
- **Push Notifications:** OneSignal Web SDK
- **PDF Export:** jsPDF + jsPDF-autotable
- **UI:** React Hot Toast, custom CSS variables

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- A [Firebase](https://console.firebase.google.com) project (Firestore + Authentication enabled)
- A [OneSignal](https://onesignal.com) app (for push notifications — optional)

### 1. Clone the repository

```bash
git clone https://github.com/your-username/fintrack.git
cd fintrack
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example env file and fill in your credentials:

```bash
cp .env.example .env
```

Then edit `.env` with your actual values:

```env
# Firebase — get from Firebase Console → Project Settings → Your Apps
VITE_FIREBASE_API_KEY=your_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id

# OneSignal — get from OneSignal Dashboard → Settings → Keys & IDs
VITE_ONESIGNAL_APP_ID=your_onesignal_app_id
VITE_ONESIGNAL_REST_API_KEY=your_onesignal_rest_api_key
```

### 4. Set up Firebase

1. Go to [Firebase Console](https://console.firebase.google.com) → Create a project
2. Enable **Firestore Database** (start in production mode)
3. Enable **Authentication** → add **Google** as a sign-in provider
4. Deploy Firestore security rules:

```bash
npx firebase-tools deploy --only firestore:rules
```

### 5. Run the development server

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 📁 Project Structure

```
fintrack/
├── public/
│   ├── OneSignalSDKWorker.js   # OneSignal service worker
│   └── favicon.svg
├── src/
│   ├── components/             # Reusable UI components
│   │   ├── layout/             # AppLayout (sidebar, topbar, nav)
│   │   ├── auth/               # Login page
│   │   ├── ui/                 # Shared UI primitives
│   │   └── ...
│   ├── context/                # React context providers
│   │   ├── AppContext.jsx       # Borrower data + actions
│   │   ├── AuthContext.jsx      # Auth state
│   │   └── NotificationContext.jsx  # In-app notification state
│   ├── firebase/               # Firebase integration
│   │   ├── config.js           # App initialization (uses .env)
│   │   ├── firestore.js        # All DB operations
│   │   └── auth.js             # Auth helpers
│   ├── onesignal/              # Push notification logic
│   │   ├── config.js           # OneSignal SDK helpers
│   │   └── notifications.js    # Payment reminder scheduler
│   ├── pages/                  # Route-level page components
│   ├── utils/                  # Loan calculations, helpers, PDF gen
│   └── routes/                 # Protected & admin route guards
├── firestore.rules             # Firestore security rules
├── .env.example                # Safe template — copy to .env
└── vite.config.js
```

---

## 🔐 Security

- All API keys are stored in `.env` (never committed to git)
- Firestore security rules enforce **per-user data isolation** — each user can only access their own data
- Firebase Authentication gates all routes
- Admin routes are protected by email-based role check

---

## 📲 Push Notifications (OneSignal)

FinTrack sends push notifications for:
- **Due Today** — payment is due right now
- **Due Tomorrow** — advance reminder
- **Overdue** — past-due payment alert

Setup:
1. Create a OneSignal app at [onesignal.com](https://onesignal.com)
2. Add your `VITE_ONESIGNAL_APP_ID` and `VITE_ONESIGNAL_REST_API_KEY` to `.env`
3. The `public/OneSignalSDKWorker.js` service worker is already in place

---

## 🏗️ Building for Production

```bash
npm run build
```

The output goes to `dist/`. Deploy to Firebase Hosting, Vercel, or Netlify.

### Deploy to Firebase Hosting

```bash
npx firebase-tools deploy --only hosting
```

---

## 📄 Firestore Data Structure

```
users/
  {uid}/
    borrowers/
      {borrowerId}/
        payments/     (subcollection)
        penalties/    (subcollection)
```

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m 'Add my feature'`
4. Push to the branch: `git push origin feature/my-feature`
5. Open a Pull Request

---

## 📧 Support

For questions or issues, open a [GitHub Issue](https://github.com/your-username/fintrack/issues) or email support.

---

## 📝 License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
