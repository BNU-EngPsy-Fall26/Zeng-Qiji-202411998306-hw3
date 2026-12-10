# 提交材料与最后验收（2026-12-10）

## 课程指定提交位置

用户要求在BNU-EngPsy-Fall26组织中新建独立的hw3仓库，格式为“姓名全称拼音-学号-hw3”。依据用户提供的原仓库及其中姓名信息，本次目标为`BNU-EngPsy-Fall26/Zeng-Qiji-202411998306-hw3`。原仓库`Zeng-Qiji-202411998306`包含前两次作业，作为身份与拼音格式参考。

2026-12-10用户完成GitHub登录，并明确选择“公开”。已通过组织新建仓库表单创建`BNU-EngPsy-Fall26/Zeng-Qiji-202411998306-hw3`；浏览器确认仓库位于正确组织、可见性Public、默认分支main，账号为qijizeng77-spec。当前仅有创建时自动初始化的README.md，尚未上传本地作业材料、未部署Pages，不视为完成提交。

## 建议提交结构

| 内容 | 路径 | 用途 |
|---|---|---|
| 项目说明 | README.md、DESIGN.md | 定义、知识、设计依据、评估、运行与AI协作说明 |
| 可运行网页 | index.html、eval.html、prototype/ | 根入口、评估台、完整前端与Three.js及许可证 |
| 两版结果 | eval_v1.csv、eval_v2.csv | 15题真实回答、人工标签与同步状态 |
| 评估证据 | evaluations/v1/、evaluations/v2/、docs/versions/ | 冻结题目、原始回答、评分、决策与源码校验 |
| 设计与来源 | docs/iteration.md、docs/sources-and-verification.md、docs/source-audit-2026-12-09.md | 设计迭代与来源复核；学生核实栏仍待真实完成 |
| 真人测试 | usability/protocol.md、questionnaire.md、task-records-real.csv、questionnaire-real.csv、confirmation-2026-12-10.json | 固定方案、匿名原始结果及主持人确认 |
| 真人分析 | docs/usability-results-2026-12-10.md | 结果、计时与证据限制、保留v2的决策 |
| 展示图片 | outputs/final-*-2026-12-10.png、outputs/README.md | 当前界面及截图范围说明 |
| 测试辅助工具 | usability/index.html、recorder*.js、recorder.css、README.md | 可复用本地记录工具 |
| 可选本地声音代码 | voice/*.py、voice/README.md、启动学习房间.ps1 | 仅在本机依赖存在时可用；不能声称克隆即有角色音色 |

勿公开原视频、参考/合成声音WAV、模型、运行时、缓存、work/、下载密钥及任何身份信息。原JSON备份保留本机供复核；公开CSV前核对是否适合公开匿名测试记录。课程摘录与角色视觉的公开条件仍需落实，不能把本地使用授权视为再分发许可。

## 已完成的收尾

五人记录与问卷已整理，用户已确认计时与实际步骤；3张当前界面截图已保存；两版正式评估归档保留。README已更新五人测试状态。

## 仍需真实人工验收

- 学生本人阅读README的目标用户、三任务与边界，并留下自己的判断。
- 学生对照课件核实知识卡/技能、周次归属与评估参考标准。AI复核摘要可作索引，不能代替学生核实记录。
- 公开仓库已创建；继续核对适合公开的材料范围，上传作业文件并部署。当前尚未上传本地作业材料或部署。
- 在真实公开HTTPS地址及另一台设备上检验文字提问、出处与历史恢复。文件入口不能只看首页，需检查实际模型请求。
- 老师要求链接放在README第一行时，部署成功后填写真实地址，不放占位链接。

只有完成后两项，才能声称“已部署、异机克隆可用、已提交”。当前没有这些证据。
