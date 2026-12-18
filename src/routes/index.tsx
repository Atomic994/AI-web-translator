import { createBrowserRouter, createHashRouter, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import AppLayout from "@/layouts/AppLayout/AppLayout";
import LocalLayout from "@/layouts/AppLayout/LocalLayout";
import { WorkspaceContentSkeleton } from "@/components/common/WorkspaceSkeleton";
import { localEdition, pagesEdition } from "@/deployment";
import HomePage from "@/pages/home/HomePage";
import FileTranslationPage from "@/features/advanced/FileTranslationPage";
const HistoryPage = lazy(() => import("@/features/history/HistoryPage"));
const SettingsPage = lazy(() => import("@/features/auth/SettingsPage"));
const AdminPage = lazy(() => import("@/features/admin/AdminPage"));
const LearningPage = lazy(() => import("@/features/learning/LearningPage"));
const ComparePage = lazy(() => import("@/features/advanced/ComparePage"));
const ExtensionPage = lazy(() => import("@/features/extensions/ExtensionPage"));

const createRouter = pagesEdition ? createHashRouter : createBrowserRouter;
export const router = createRouter([{
  path: "/", element: localEdition ? <LocalLayout /> : <AppLayout />, children: [
    { index: true, element: <HomePage /> },
    { path: "image", element: <FileTranslationPage key="image" mode="image" /> },
    { path: "document", element: <FileTranslationPage key="document" mode="document" /> },
    { path: "compare", element: <Suspense fallback={<WorkspaceContentSkeleton />}><ComparePage /></Suspense> },
    { path: "extensions", element: <Suspense fallback={<WorkspaceContentSkeleton />}><ExtensionPage /></Suspense> },
    { path: "login", element: null }, { path: "register", element: null }, { path: "reset-password", element: null },
    { path: "history", element: <Suspense fallback={<WorkspaceContentSkeleton />}><HistoryPage key="history" /></Suspense> },
    { path: "favorites", element: <Suspense fallback={<WorkspaceContentSkeleton />}><HistoryPage key="favorites" favorites /></Suspense> },
    { path: "settings", element: <Suspense fallback={<WorkspaceContentSkeleton />}><SettingsPage /></Suspense> },
    { path: "admin/*", element: <Suspense fallback={<WorkspaceContentSkeleton />}><AdminPage /></Suspense> },
    { path: "actions", element: <Navigate to="/settings?section=translation&newAction=1" replace /> },
    ...(["vocabulary", "glossary"] as const).map(section => ({
      path: section, element: <Suspense fallback={<WorkspaceContentSkeleton />}><LearningPage key={section} section={section} /></Suspense>,
    })),
    { path: "*", element: <p role="status">404</p> },
  ],
}]);
