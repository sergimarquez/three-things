import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider } from "react-router-dom";
import Layout from "./layout/Layout";
import Home from "./pages/Home";
import Archive from "./pages/Archive";
import Streak from "./pages/Streak";
import Export from "./pages/Export";
import Instructions from "./pages/Instructions";
import YearReview from "./pages/YearReview";
import MonthlyReviewPage from "./pages/MonthlyReviewPage";
import Settings from "./pages/Settings";
import ErrorBoundary from "./components/ErrorBoundary";

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route path="/" element={<Layout />}>
      <Route
        index
        element={
          <ErrorBoundary>
            <Home />
          </ErrorBoundary>
        }
      />
      <Route
        path="archive"
        element={
          <ErrorBoundary>
            <Archive />
          </ErrorBoundary>
        }
      />
      <Route
        path="streak"
        element={
          <ErrorBoundary>
            <Streak />
          </ErrorBoundary>
        }
      />
      <Route
        path="export"
        element={
          <ErrorBoundary>
            <Export />
          </ErrorBoundary>
        }
      />
      <Route
        path="instructions"
        element={
          <ErrorBoundary>
            <Instructions />
          </ErrorBoundary>
        }
      />
      <Route
        path="year-review"
        element={
          <ErrorBoundary>
            <YearReview />
          </ErrorBoundary>
        }
      />
      <Route
        path="monthly-review/:month"
        element={
          <ErrorBoundary>
            <MonthlyReviewPage />
          </ErrorBoundary>
        }
      />
      <Route
        path="settings"
        element={
          <ErrorBoundary>
            <Settings />
          </ErrorBoundary>
        }
      />
    </Route>
  )
);

function App() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  );
}

export default App;
