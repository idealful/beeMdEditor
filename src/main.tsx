import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { IS_ANDROID } from "./platform";
import { restoreTheme } from "./theme";

if (IS_ANDROID) document.documentElement.dataset.platform = "android";
// Android는 앱이 테마를 바꿀 수 없어서 늘 폰 설정을 따른다.
else void restoreTheme();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
