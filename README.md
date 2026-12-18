# 鲤梦

像素绘画风格的水面：两尾比船还大的锦鲤，绕着提灯的女孩游动、跃起，水色随晨昼暮夜变换。

*A pixel-painted koi pond in WebGL: two giant koi circle a girl with a lantern. Open `index.html` in a browser, or run `npm start`.*

![鲤梦预览](docs/preview.webp)

画面全部由代码实时生成，没有用外部图片或模型。

## 怎么运行

三种办法，选一种就行。

### 办法一：直接打开，什么都不用装

1. [点这里下载压缩包](https://github.com/alexdegit/koi-dream/archive/refs/heads/main.zip)，解压。
2. 双击文件夹里的 `index.html`，用 Chrome、Edge 或 Safari 打开。

下载完以后不用联网也能看。

### 办法二：交给你的 AI agent

把下面这段话原样发给 Claude Code、Codex、Cursor 之类能操作你电脑的 AI：

```text
帮我把这个网页项目下载到本地并跑起来：https://github.com/alexdegit/koi-dream
先读 README。电脑上有 Node.js 20.11 或更高版本，就在项目文件夹里运行 npm start（不用先装依赖）；没有就用 python3 -m http.server 8000 --bind 127.0.0.1；两个都没有，就直接用浏览器打开 index.html。
跑起来以后在浏览器里打开，确认画面正常、没有报错，再把网址、怎么操作、怎么停止告诉我。
```

### 办法三：自己起一个本地服务

1. 下载并解压：[压缩包](https://github.com/alexdegit/koi-dream/archive/refs/heads/main.zip)。会用 Git 的话，运行 `git clone https://github.com/alexdegit/koi-dream.git`。
2. 打开命令行，进入这个文件夹：
   - **Mac**：打开“终端”，输入 `cd` 和一个空格，把文件夹拖进窗口，按回车。
   - **Windows**：打开文件夹，在地址栏输入 `cmd`，按回车。
3. 启动服务，下面两种任选：

   **装了 [Node.js](https://nodejs.org/)（20.11 或更高版本）**

   ```bash
   npm start
   ```

   浏览器会自动打开 http://localhost:5173 。不用先运行 `npm install`。如果端口被占用，以命令行里显示的网址为准。

   **装了 Python 3**

   ```bash
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

   然后自己在浏览器打开 http://localhost:8000 。Windows 上把 `python3` 换成 `py`。
4. 看完回到命令行，按 `Ctrl + C` 停止。

## 怎么玩

| 操作 | 效果 |
|---|---|
| 点击水面 | 锦鲤跃出水面 |
| 滚轮 / 方向键 | 切换晨、昼、暮、夜，颜色从女孩脚下荡开 |
| 按住拖动 | 转动视角 |
| 放着不动 | 过一会儿鱼会自己跃起 |

## 遇到问题

- **画面是黑的或空白**：在浏览器设置里打开“硬件加速 / 图形加速”，再重启浏览器。网页需要 WebGL 2。
- **卡顿**：页面会自动降低清晰度。还是卡，就在网址后面加 `?q=0.5`，例如 `http://localhost:5173/?q=0.5`。
- **提示找不到 `npm`**：说明没装 Node.js，用办法一就行。
- **测试范围**：在 Mac 的 Chrome 上测试过，没有在 Windows 和真手机上测过。有问题欢迎提 [Issue](https://github.com/alexdegit/koi-dream/issues)。

## 改成你自己的

根目录的 `index.html` 是打包好的成品，要改就改 `src/`，再重新打包：

```bash
npm install
npm run dev
```

`npm run dev` 会起服务并盯着 `src/`，保存后刷新浏览器就能看到。只想打包一次，用 `npm run build`。

| 文件 | 内容 |
|---|---|
| `src/index.html` | 页面文字和样式 |
| `src/main.js` | 场景、水面、像素化渲染和交互 |
| `src/models.js` | 锦鲤和女孩的模型（代码生成） |
| `src/common.js` | 滚动、缓动、自动调节清晰度 |
| `src/fonts.css` | 字体，只包含页面用到的字 |

加了新的汉字，可能会显示成系统字体，因为 `fonts.css` 里没有那个字。

## 同系列的其他作品

- [花信](https://github.com/alexdegit/huaxin-flowers)：牡丹、荷花、绿绒蒿、山茶、昙花，五种花从花苞开到盛放，换花时漫天花瓣。
- [坠入](https://github.com/alexdegit/black-hole-descent)：一路滚动坠入黑洞：光线弯曲、越过视界、穿过时间隧道，从另一边出来。
- [千里江山](https://github.com/alexdegit/qianli-jiangshan)：画卷展开，乘舟入画：一幅可以走进去的青绿山水，有青绿、浅绛、雪霁、金碧四种设色。
- [朔](https://github.com/alexdegit/shuo-watch)：一只机械表，往下滚就拆成 116 个零件，看完游丝和背面再合回去，指针走的是真实时间。

## 许可

代码用 [MIT](LICENSE) 许可，可以自由使用、修改、商用，保留版权声明即可。

用到的第三方内容，许可全文在 [`licenses/`](licenses)：

- [three.js](https://threejs.org/)：MIT
- [思源宋体 Source Han Serif](https://github.com/adobe-fonts/source-han-serif)：SIL OFL 1.1，已裁剪
- [Silkscreen](https://fonts.google.com/specimen/Silkscreen)：SIL OFL 1.1，已裁剪
