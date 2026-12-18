# 实验 9 可重复评测

基线为 `d712a54d7da5502bb0fd48cc0f80cb7fa5b01838`，仓库为 [edu-3d](https://github.com/ww-145/edu-3d)。
第一轮替换建模运行时的资料范围和 Prompt。第二轮增加 502/503 的一次有界重试。两个修改版以本地文件存档。

## 执行

准备 Node.js、Git、tar，并完成 `edu-3d-backend` 的依赖安装。在后端目录执行以下命令可使用已归档的实验 9 快照运行。

```powershell
node evaluation/experiment9/run.cjs .\experiment9-results
```

仓库的 `recorded-results/` 保存三组原始结果与源码快照。使用仓库里的快照复跑时，请选用独立输出目录。

```powershell
node evaluation/experiment9/run.cjs .\experiment9-replay .\evaluation\experiment9\recorded-results\version-files
```

使用本地实验报告配套的证据包时，将包内的 `run.cjs` 与 `cases.json` 复制到后端的 `evaluation/experiment9/`，并把证据包位置填入命令。

```powershell
node evaluation/experiment9/run.cjs .\experiment9-replay 'F:\证据包解压目录\results\version-files'
```

运行器通过真实问答函数与 HTTP 客户端访问 127.0.0.1 的受控接口，并禁用向量。额外建模资料设为空，不读写数据库。测试参数为 Top 3、阈值 2、单轮预算 250 ms、温度 0.2、最大生成 600 Token。每个用例重新初始化故障序列，计数是本机模拟数据，实际付费费用为 0。毫秒数随运行环境变化。

## 证据文件

- `cases.json` 包含 25 个固定用例、注入条件与可核对期望。
- `config.example.json` 记录此次运行的参数示例。
- `base.json`、`R1.json`、`R2.json` 含全量逐条输出和 Trace。按 `id` 查用例，`taskId` 可关联当次执行，`humanReview` 可填人工复核结果。
- `stability.json` 含 5 题 × 2 版本 × 3 次额外运行。三组全量运行的统计见 `summary.json` 和 `matrix.csv`。
- `version-files/` 含相对基线替换的运行文件。验证可将这些文件与 `summary.json` 中的 SHA-256 对照。
- `recorded-results/replay/` 含用归档源码独立复跑的汇总与矩阵。
- 本地实验报告证据包的 `figures/` 含项目网页截图，截图使用独立临时数据库和本机模拟模型。

线上模型的质量与费用需另做实测。
