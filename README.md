<div align="center">

# 高数题库 · 高等数学（上）

**1443 道选择题 · 8 章 56 节 · KaTeX 公式排版 · 完全离线**

[![Android](https://img.shields.io/badge/Android-5.0%2B-3DDC84?logo=android&logoColor=white)](#安装)
[![APK](https://img.shields.io/badge/APK-543%20KB-success)](#安装)
[![KaTeX](https://img.shields.io/badge/公式-KaTeX-329994)](#技术实现)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

<img src="docs/screenshot.png" width="620" alt="高数题库桌面端">
<img src="docs/screenshot-mobile.png" width="260" alt="高数题库手机端">

</div>

---

## 这是什么

把《高等数学（上）》第一至七章 + 考研真题，做成 **1443 道四选一选择题**，配上能正常显示积分号、极限、矩阵的移动端界面。

最烦的从来不是不会做，而是题目里的公式在手机上糊成一团。所以这套题库的每一道题干、每一个选项、每一条解析，都走 **KaTeX** 排版 —— $\int_0^1 x^2\,dx$、$\lim\limits_{x\to 0}\frac{\sin x}{x}$ 该长什么样就长什么样。KaTeX 和字体全部离线打包，不联网也能渲染。

## 功能

| 入口 | 说明 |
| --- | --- |
| **全部题目** | 1443 题一次性开刷，可选顺序 / 乱序 |
| **随机模拟** | 随机抽 30 题成卷，做完直接出分，考前手感训练 |
| **错题重练** | 答错的题自动入池，只刷错题，答对后移出 |
| **我的收藏** | 值得反复看的题（典型题、易错题、证明思路）单独留一份 |
| **学习统计** | 已做 / 正确率 / 错题待复习 / 收藏数 / 各章进度 |
| **章节树** | 侧栏按"章 → 节"展开，56 个小节可单独成卷 |

细节：

- 一题一屏，点选项立刻判对错，下方给出**解析 + 原书出处**（如"习题 1-1 第 1(1) 题"）
- 做题计时，答完一套给正确率与用时
- 错题、收藏、进度全部落 `localStorage`，关掉再打开接着做
- 手机上是抽屉式侧栏 + 左右滑动切题；电脑上自动变成三栏布局
- 无广告、无登录、无后台请求

## 题库构成

| 章 | 内容 | 题量 |
| --- | --- | --- |
| 第一章 | 函数与极限 | 262 |
| 第二章 | 导数与微分 | 224 |
| 第三章 | 微分中值定理与导数的应用 | 169 |
| 第四章 | 不定积分 | 217 |
| 第五章 | 定积分 | 193 |
| 第六章 | 定积分的应用 | 76 |
| 第七章 | 微分方程 | 219 |
| 附录 | 考研真题选解 | 83 |
| | **合计（56 个小节）** | **1443** |

原书的计算题、证明题、判断题、填空题统一改写为四选一，**题意与原书一致**，答案解析附出处与思路。

## 安装

1. 下载 [`apk/calculus-quiz-v1.0.apk`](apk/calculus-quiz-v1.0.apk)（543 KB，体积主要花在 KaTeX 字体上）

> 也可以直接在 [Releases](https://github.com/zbzxqwq/calculus-quiz\README.md/releases) 页面下载最新安装包。
2. 手机上安装，允许"安装未知来源应用"
3. 打开即用，**离线可跑**

要求 Android 5.0+（`minSdkVersion 21`，`targetSdkVersion 34`）。

## 在浏览器里直接跑

这个项目是**多文件**结构，`fetch('bank.json')` 读题库，所以要起个本地服务（直接双击 `index.html` 会被浏览器的 `file://` 跨域策略挡住）：

```bash
git clone https://github.com/zbzxqwq/calculus-quiz.git
cd calculus-quiz/app
python -m http.server 8000   # 打开 http://localhost:8000
```

## 项目结构

```
.
├── app/
│   ├── index.html          # 页面骨架
│   ├── app.js              # 业务逻辑（题库加载、判分、错题、统计、KaTeX 渲染）
│   ├── bank.json           # 题库数据（1443 题，约 700 KB）
│   ├── style.css           # 桌面端样式
│   ├── mobile.css          # 移动端适配
│   ├── android.js          # 移动端交互增强（抽屉侧栏、边缘滑动）
│   └── vendor/             # KaTeX 0.16（js + css + 20 个 woff2 字体，全离线）
├── apk/
│   └── calculus-quiz-v1.0.apk
├── docs/
│   ├── screenshot.png
│   └── screenshot-mobile.png
├── LICENSE
└── README.md
```

## 技术实现

- **数据与界面分离**：题库是独立 `bank.json`，改题不用碰一行 JS。
- **KaTeX 渲染**：用 `TreeWalker` 遍历文本节点，遇到 `$...$` 就地替换为 KaTeX 生成的 DOM —— 只处理文本、不碰标签，所以题干里混排中文和公式也不会炸。字体全离线，首屏无外部请求。
- **响应式**：桌面端 `style.css` 侧栏 + 内容双栏；窄屏加载 `mobile.css` 收成抽屉，`android.js` 补手感（`touchstart/touchmove` 判方向，左缘右滑开侧栏，水平滑动切题）。
- **状态**：`state` 集中管理 `view / queue / pos / answers / wrong / fav`，`localStorage` 键 `gaoshu_bank_v2`。
- **Android 壳**：`WebView` 加载 `file:///android_asset/index.html`，开启 JS / DOM Storage / FileAccess。

题目数据结构（`bank.json`）：

```json
{
  "id": "1-1-001",
  "source": "习题1-1 第1(1)题",
  "stem": "函数 $y=\\sqrt{3x+2}$ 的自然定义域是（ ）",
  "options": ["$\\left(-\\frac{2}{3},+\\infty\\right)$", "..."],
  "answer": 1,
  "explain": "由 $3x+2\\geqslant 0$ 得 $x\\geqslant-\\frac{2}{3}$，端点可取。",
  "difficulty": 1
}
```

想加题：往对应 `sections[].questions[]` 里塞一条，`answer` 用 0–3 的索引，公式写成 `$...$` 即可。

## 数据与隐私

- 所有题目、字体、脚本都在安装包内，**不发起任何网络请求**，不需要账号，不做统计埋点。
- 进度仅存本机 `localStorage`（`gaoshu_bank_v2`）。
- 说明：manifest 中保留了壳模板自带的 `INTERNET` 权限，但页面实际不使用网络；如需绝对干净，删掉该权限重新打包即可（不影响功能）。

## 免责声明

- 题目依据同济版《高等数学》（第八版）上册习题与《习题全解指南》整理，**仅供个人学习使用**，不得用于商业用途。
- 解析为个人整理，可能有错漏，**不构成考试依据**，请以教材与教师讲解为准。
- 原书著作权归原作者与出版方所有；若权利人认为内容侵权，请通过 Issue 联系，会立即删除。

## 贡献

发现错题、错答案、公式渲染问题，欢迎提 Issue / PR —— 改的只是 `app/bank.json`，不需要懂 Android。

## License

代码部分 [MIT](LICENSE) © 2026 石家乐 (zbzxqwq)；题目内容版权归原作者与出版方，本项目仅作学习交流整理。
