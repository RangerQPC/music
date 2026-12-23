# 声影

个人自用的 macOS 音乐 / 视频播放器。单机运行，没有服务端、账号系统和云同步。

技术栈：Electron 45 + React 19 + TypeScript + SQLite（Node 内置 `node:sqlite`）+ hls.js + zustand。

## 直接打开

已经打包好的应用在：

```text
release/mac-arm64/声影.app
```

或使用压缩包：`release/声影-0.1.0-mac-arm64.zip`。

双击即可。它是本机临时签名（ad-hoc）的版本，没有做 Apple 公证；如果 macOS 第一次拦截，右键应用 →「打开」。

## 现在能做什么

- **本地音乐**：选择文件夹，递归扫描音频；用文件名或内嵌标签显示标题、歌手、专辑、封面和时长。
  只记录路径，不复制文件；支持 mp3、m4a、m4b、aac、flac、wav、ogg、oga、opus。
- **B 站音乐**：在应用内打开 B 站官方登录页扫码登录；关键词搜索视频；粘贴 BV 号或带 BV 号的链接；
  只播放音频流，不渲染视频轨。支持多 P 视频的选集。
- **视频**：同时通过金鹰资源、豪华资源、U酷影视三个 VOD 接口搜索；查看详情、线路和选集，
  在应用内用 hls.js 播放 m3u8。播放失败会提示，可重试或换线路。
- **歌单、播放队列与播放历史**：歌单里同时可以放本地歌曲和 B 站分 P；历史记录音乐和视频，可点击回放。
- 本地音乐页面可以搜索、播放全部、移除文件夹、重新扫描。
- **重复项默认不显示**：列表顶部会显示「已隐藏 32 个重复版本」，点「显示重复项」可临时查看全部；只是显示层过滤，不移动、不删除 Music 里的文件。

暂时没有做：Windows、Android/iOS、视频下载或转码、弹幕、视频收藏夹、B 站收藏夹导入、外部 JS 插件、云同步。

## 使用说明

- **本地音乐**：进入「本地音乐」→「添加文件夹」。文件夹里的音频变化后点「重新扫描」。
- **B 站**：进入「B站音乐」→「扫码登录」，登录窗口打开的是 B 站官方登录页。
  登录态保存在本机的 Electron 会话分区，不上传；在页面右上角可以退出登录。
  未登录也能使用一部分搜索和播放。
- **BV 播放**：把包含 `BVxxxxxxxxxx` 的链接或 BV 号直接粘进 B 站搜索框，按搜索即可。
  如果拿到的是 `b23.tv` 短链，目前需要先转成带 BV 号的完整链接。
- **视频**：进入「视频」搜索片名 → 点海报 → 选线路和集数 → 播放。
  搜索结果可按来源筛选，某个来源失败不会影响其他来源。

## 已知问题和边界

- B 站没有公开的 Web 搜索 / 播放 API。这里的登录、搜索、播放走的是 B 站网页使用的接口，
  属于非官方接入，可能因为接口或风控变化而失效。请求是低频、手动的；不尝试绕过付费、大会员或地区限制。
  真登录后刷新状态、获取高音质需要你自己实际扫码验证一次。
- 三个视频源是第三方采集站，内容授权来源无法确认，仅建议本机自用，不要公开分发。
  线路 CDN 会不稳定：测试时同一部片子的不同来源、甚至同一来源的不同域名，有的可播、有的会 403/502。
  遇到时换一部片、重试或换来源。
- 本地音乐如果是 APE/WMA 这类 Chromium 原生不支持的格式，不会出现在扫描结果里。
- 重复项清单来自这次对 `Desktop/music` 的人工核对，清单在 `src/renderer/src/lib/knownDuplicates.ts`；它不是自动音频指纹去重，以后新加入的重复音频不会自动隐藏。
- 目前只打包了 macOS arm64（当前机器架构）。没有 Apple Developer 签名。

## 开发

要求：macOS arm64，Node.js ≥ 22（当前用 22.22），npm。

```bash
npm install
npm run dev          # 开发模式
npm run build        # 类型检查 + 构建到 out/
npm run package      # 重新打包 release/mac-arm64/声影.app，并做 ad-hoc 签名
npm test             # 本地无网络冒烟测试（会构建并启动 Electron）
npm run test:online  # 可选：B 站搜索 + 音频解析 + 视频源搜索（需要网络，可能波动）
```

如果 Electron 二进制下载很慢，可以给 `npm run dev` 设置
`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`。

应用数据在 `~/Library/Application Support/ShengYing/`（SQLite + 封面缓存 + B 站会话）。
测试时可用环境变量 `SHENGYING_USER_DATA` 指定临时目录，避免碰到正常数据。

## 目录

```text
src/main/            Electron 主进程
  db.ts              SQLite 数据层（本地曲库、歌单、历史）
  library.ts         文件夹扫描与元数据提取
  mediaProxy.ts      本地 127.0.0.1 流代理（请求头、Range、m3u8 重写、Node fetch 兜底）
  bilibili.ts        B 站登录会话、WBI 签名、搜索、音频流解析
  video.ts           三个 MacCMS VOD 源的搜索和详情适配
src/preload/         contextBridge + IPC
src/renderer/        React 界面、播放器、歌单、历史
src/shared/          主进程和界面共享的类型
tests/               冒烟测试
```
