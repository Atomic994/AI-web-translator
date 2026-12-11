import { createBrowserRouter } from "react-router-dom";
import { lazy, Suspense } from "react";
import AppLayout from "@/layouts/AppLayout/AppLayout";
import HomePage from "@/pages/home/HomePage";
const HistoryPage = lazy(() => import("@/features/history/HistoryPage"));
const SettingsPage = lazy(() => import("@/features/auth/SettingsPage"));
const AdminPage = lazy(() => import("@/features/admin/AdminPage"));
const LearningPage = lazy(() => import("@/features/learning/LearningPage"));
const FileTranslationPage = lazy(() => import("@/features/advanced/FileTranslationPage"));
const ComparePage = lazy(() => import("@/features/advanced/ComparePage"));

export const router = createBrowserRouter([{
  path: "/", element: <AppLayout />, children: [
    { index: true, element: <HomePage /> },
    { path: "image", element: <Suspense><FileTranslationPage key="image" mode="image" /></Suspense> },
    { path: "document", element: <Suspense><FileTranslationPage key="document" mode="document" /></Suspense> },
    { path: "compare", element: <Suspense><ComparePage /></Suspense> },
    { path: "login", element: null }, { path: "register", element: null }, { path: "reset-password", element: null },
    { path: "history", element: <Suspense><HistoryPage key="history" /></Suspense> },
    { path: "favorites", element: <Suspense><HistoryPage key="favorites" favorites /></Suspense> },
    { path: "settings", element: <Suspense><SettingsPage /></Suspense> },
    { path: "admin/*", element: <Suspense><AdminPage /></Suspense> },
    ...(["actions", "vocabulary", "glossary"] as const).map(section => ({
      path: section, element: <Suspense><LearningPage key={section} section={section} /></Suspense>,
    })),
    { path: "*", element: <p role="status">404</p> },
  ],
}]);
