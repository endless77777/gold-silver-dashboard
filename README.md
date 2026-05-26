# 实时黄金白银价格看板

这是一个可部署到 Vercel 的 Next.js + TypeScript 项目，用于展示黄金、白银实时价格、人民币/克换算、北京时间当日 00:00 起的涨跌幅，以及一个月、三个月、半年、一年的价格走势图。前端只请求本项目的 `/api/metals`，第三方 API Key 只在服务端读取，不会暴露到浏览器。

## 技术栈

- Next.js App Router
- TypeScript
- Tailwind CSS
- Recharts
- Vercel
- 服务端接口：`app/api/metals/route.ts`

## 本地运行

安装依赖：

```bash
npm install
```

如果你在 Windows PowerShell 中遇到 `npm.ps1` 脚本被禁止运行，可以改用：

```powershell
npm.cmd install
```

创建环境变量文件：

```bash
cp .env.example .env.local
```

Windows PowerShell 可以使用：

```powershell
copy .env.example .env.local
```

启动开发环境：

```bash
npm run dev
```

Windows PowerShell 可以使用：

```powershell
npm.cmd run dev
```

浏览器访问：

```text
http://localhost:3000
```

## 环境变量

推荐使用 Metal Sentinel，也就是 RapidAPI 上的贵金属接口。`.env.local` 示例：

```env
USE_MOCK_DATA=false
METALS_API_PROVIDER=metal-sentinel
METALS_API_KEY=你的RapidAPIKey
METALS_API_BASE_URL=https://metal-sentinel.p.rapidapi.com
RAPIDAPI_HOST=metal-sentinel.p.rapidapi.com
```

如果你只是想先看页面效果，不接真实接口：

```env
USE_MOCK_DATA=true
METALS_API_PROVIDER=metal-sentinel
METALS_API_KEY=
METALS_API_BASE_URL=https://metal-sentinel.p.rapidapi.com
RAPIDAPI_HOST=metal-sentinel.p.rapidapi.com
```

不要使用 `NEXT_PUBLIC_METALS_API_KEY` 保存密钥。凡是 `NEXT_PUBLIC_` 开头的环境变量都会暴露到前端。

## 数据源说明

当前支持两个服务端数据源：

| Provider | 环境变量值 | 说明 |
| --- | --- | --- |
| Metal Sentinel | `metal-sentinel` | 推荐，RapidAPI Key，免费额度更高 |
| GoldAPI.io | `goldapi` | 兼容旧配置，免费额度较低 |

Metal Sentinel 默认请求：

- 实时黄金：`GET /metal-quote?symbol=AU&currency=USD&timestamp=Unix秒`
- 实时白银：`GET /metal-quote?symbol=AG&currency=USD&timestamp=Unix秒`
- 实时汇率：`GET /forex-quote?...`
- 历史黄金：`GET /metal-history?symbol=AU&currency=USD&startTime=Unix秒&endTime=Unix秒&limit=30`
- 历史白银：`GET /metal-history?symbol=AG&currency=USD&startTime=Unix秒&endTime=Unix秒&limit=30`

`/api/metals` 支持区间参数：

```text
/api/metals?range=1m
/api/metals?range=3m
/api/metals?range=6m
/api/metals?range=1y
```

涨跌和涨跌幅以北京时间当日 `00:00` 为基准计算。人民币/克按实时 USD/CNY 汇率换算：

```text
元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035
```

请求头：

```text
X-RapidAPI-Key: 你的RapidAPIKey
X-RapidAPI-Host: metal-sentinel.p.rapidapi.com
```

## 接口返回格式

`GET /api/metals` 会统一返回：

```json
{
  "updatedAt": "2026-05-26T12:00:00.000Z",
  "unit": "USD/oz",
  "cnyUnit": "CNY/g",
  "prices": {
    "gold": {
      "symbol": "XAU",
      "name": "黄金",
      "price": 2350.12,
      "priceCnyPerGram": 546.12,
      "change": 12.3,
      "changePercent": 0.52
    },
    "silver": {
      "symbol": "XAG",
      "name": "白银",
      "price": 31.25,
      "change": -0.18,
      "changePercent": -0.57
    }
  },
  "history": {
    "gold": [{ "date": "2026-04-26", "price": 2300.12 }],
    "silver": [{ "date": "2026-04-26", "price": 30.12 }]
  },
  "conversion": {
    "usdCnyRate": 7.23,
    "formula": "元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035"
  },
  "changeBasis": {
    "timezone": "Asia/Shanghai",
    "label": "北京时间当日 00:00"
  },
  "source": {
    "type": "api",
    "name": "Metal Sentinel"
  }
}
```

## 缓存策略

- 实时价格缓存 60 秒。
- 各区间历史价格缓存 24 小时。
- `/api/metals` 使用 `Cache-Control: s-maxage=60, stale-while-revalidate=300`，让 Vercel CDN 缓存接口响应。
- `lib/metalsApi.ts` 内部也有模块级缓存；真实 API 请求还使用 Next.js `fetch` 的 `next.revalidate`。
- 页面每 60 秒自动刷新一次，但刷新的是本项目 `/api/metals`，浏览器不会直接请求第三方 API。

## 单位与人民币换算预留

当前页面显示美元/盎司：`USD/oz`。

如果之后接入美元兑人民币汇率，可以使用 `lib/format.ts` 中的函数：

```ts
usdPerOunceToCnyPerGram(usdPerOunce, usdCnyRate);
```

换算公式：

```text
元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035
```

## 推送到 GitHub

```bash
git init
git add .
git commit -m "Initial metals price dashboard"
git branch -M main
git remote add origin https://github.com/你的用户名/你的仓库名.git
git push -u origin main
```

## 部署到 Vercel

1. 登录 [Vercel](https://vercel.com/)。
2. 点击 `Add New...` -> `Project`。
3. 选择刚推送到 GitHub 的仓库并导入。
4. Framework Preset 选择 `Next.js`。
5. 在 `Environment Variables` 添加：

```text
USE_MOCK_DATA=false
METALS_API_PROVIDER=metal-sentinel
METALS_API_KEY=你的RapidAPIKey
METALS_API_BASE_URL=https://metal-sentinel.p.rapidapi.com
RAPIDAPI_HOST=metal-sentinel.p.rapidapi.com
```

6. 点击 `Deploy`。
7. 修改环境变量后必须重新部署。
8. 部署成功后，复制 Vercel 生成的网址，例如：

```text
https://your-project-name.vercel.app
```

这个网址可以直接分享给别人。

## 常见错误

- `API_KEY_MISSING`：没有配置 `METALS_API_KEY`，或 `USE_MOCK_DATA=false` 时 API Key 为空。
- `API_KEY_INVALID`：RapidAPI Key 无效，或没有订阅 Metal Sentinel 的套餐。
- `API_QUOTA_EXCEEDED`：第三方 API 额度可能用完。
- `NO_HISTORY_DATA`：历史价格接口没有返回数据，可能是接口字段变化、套餐权限不足或接口临时异常。
