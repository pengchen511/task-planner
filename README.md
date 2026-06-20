# Task Planner

QQ 聊天记录 → 任务提取 → 工作规划 → 进度跟踪

## 技术栈

React + Vite + TypeScript + Tailwind CSS + shadcn/ui + Zustand + Recharts

## 快速开始

```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`

## 功能模块

| 模块 | 说明 |
|------|------|
| 消息导入 | 上传/粘贴 QQ 聊天记录，自动解析并提取任务 |
| 任务看板 | 三列看板（待办/进行中/已完成），拖拽管理 |
| 每日更新 | 日期维度管理，工作日志 + 快照 |
| 汇总报表 | 按项目/负责人/时间多维度统计，含趋势图 |
| 进度简报 | 一键生成工作简报，复制或导出 TXT |

## 数据存储

所有数据存储在浏览器 localStorage，关掉服务器不会丢失。定期使用侧边栏「导出数据」备份 JSON。
