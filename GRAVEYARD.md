# GRAVEYARD.md — Nhật ký lỗi & Ngắt mạch (Circuit Breaker)

## 2026-12-01 — `npm.cmd run build` (Next.js 16.4.6 Turbopack) thất bại 2 lần liên tiếp

- **Bối cảnh:** Sau khi hoàn tất 7 bản vá UI/UX (`FocusOverlay.tsx`, `PullCordLamp.tsx`, `globals.css`, `PersonalMetricsWidget.tsx`, `tests/ui/corner-hud.test.tsx`), `typecheck`, `lint` và toàn bộ `vitest` (`24/24` file, `149/149` test) đều xanh; khi chạy kiểm tra `npm.cmd run build` gặp lỗi Turbopack ở bước xử lý PostCSS cho `src/app/globals.css`.
- **Giả thuyết đã thử:**
  1. **Lần 1 (Standard Sandbox):** Chạy `npm.cmd run build` trong sandbox với giả thuyết môi trường sandbox giới hạn quá trình tạo child process / IPC của Turbopack.
  2. **Lần 2 (`BypassSandbox: true`):** Chạy `npm.cmd run build` ngoài sandbox với giả thuyết bỏ giới hạn sandbox sẽ cho phép Turbopack spawn Node PostCSS worker thành công (như lần build trước đó lúc 14:21). Cả hai lần vẫn cho cùng một lỗi y hệt.
- **Log lỗi chính xác:**
```text
Error [TurbopackInternalError]: [project]/src/app/globals.css [app-client] (css)

Caused by:
- creating new process
- node process exited before we could connect to it with exit code: 0
...
- [project]/src/app/globals.css [app-client] (css)
- Execution of primary_chunkable_referenced_modules failed
- Execution of <CssModule as Module>::references failed
- Execution of parse_css failed
- Execution of <PostCssTransformedAsset as Asset>::content failed
- Execution of PostCssTransformedAsset::process failed
- Execution of evaluate_webpack_loader failed
- creating new process
- node process exited before we could connect to it with exit code: 0
  Process output:

  Process error output:
```
  (Panic logs: `C:\Users\LEGION\AppData\Local\Temp\next-panic-630f426362b126090e48932abb7f14c2.log` và `C:\Users\LEGION\AppData\Local\Temp\next-panic-43ecaf6c51db03f28e23b03d82e873f.log`.)
- **Nguyên nhân gốc rễ (nhận định, chưa xác minh do dừng theo Circuit Breaker):** Child Node process do Turbopack (`evaluate_webpack_loader` / PostCSS cho `src/app/globals.css`) spawn trên Windows tự thoát với `exit code: 0` và stdout/stderr rỗng trước khi Turbopack kết nối IPC — nghi ngờ trạng thái `.next` / Turbopack worker trên OneDrive hoặc vấn đề tương tác process Turbopack trên Windows (`--webpack` fallback hoặc xóa cache `.next` ngoài OneDrive chưa được thử do kích hoạt Ngắt mạch 2 lần sai).

## 2026-12-01 (Cập nhật sau Big Update `SettingsView.tsx`) — Chẩn đoán phân tách Turbopack vs Webpack

- **Thử nghiệm chẩn đoán:** Sau khi hoàn tất `SettingsView.tsx` (`typecheck`, `eslint`, và `24/24` file / `149/149` test xanh), chạy thử `npx.cmd next build --webpack` (lần trong sandbox gặp `EPERM: mkdir .next\types\app\api\stocks`; khi chạy với `BypassSandbox: true` thì **thành công exit code 0**: compile xong trong `5.1s`, `Finished TypeScript in 5.1s`, generate `4/4` static pages và đủ toàn bộ route `/`, `/embed`, `/api/*`).
- **Xác nhận:** Chạy lại `npm.cmd run build` (mặc định dùng Turbopack) cả trong và ngoài sandbox đều vẫn tái hiện đúng lỗi `TurbopackInternalError` ở `[project]/src/app/globals.css [app-client] (css) -> evaluate_webpack_loader -> node process exited before we could connect to it with exit code: 0`.
- **Kết luận:** Mã nguồn CSS (`src/app/globals.css`), Tailwind v4, TypeScript và React build hoàn toàn sạch lỗi (đã xác minh qua `next build --webpack`); lỗi `npm run build` nằm ở cơ chế spawn child Node process IPC của Turbopack trên môi trường Windows/OneDrive này (thư mục `.next\cache` mang thuộc tính `dar--l`). Đề xuất kiểm tra/dọn `.next` ngoài OneDrive hoặc chuyển sang `/plan` nếu cần chỉnh cấu hình build hệ thống.
