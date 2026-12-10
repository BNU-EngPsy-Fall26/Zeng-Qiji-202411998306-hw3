# 本机动态音色服务

## 启动

在项目根目录运行 PowerShell：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\启动学习房间.ps1
```

然后访问 http://127.0.0.1:8765/ 。脚本复用已启动的服务，不结束其他程序。也可分别运行 Python 3.10 的 `python -m http.server 8765 --bind 127.0.0.1 --directory prototype` 和 `python -u voice/server.py`。

默认 Python：`%LOCALAPPDATA%/Programs/Python/Python310/python.exe`。其他位置可用启动脚本的 `-PythonPath` 参数或 `SHIN_PYTHON` 指定。当前已安装的隔离运行时是 Windows Python 3.10 版本；本仓库代码本身不包含模型与运行时。

## 本机依赖

默认资产目录 `work/voice/edit/`，包括 `runtime/` 中的 sherpa-onnx 2.0.3、`models/sherpa-onnx-zipvoice-distill-int8-zh-en-emilia/`、`downloads/vocos_24khz.onnx`、`reference.wav`、`reference.txt`。参考音频和文字必须匹配。此目录不进入公开 Git 提交；其他机器需要另行准备相容依赖与有权使用的参考素材，不能只克隆仓库就运行语音。

已保留用户认可的同一参考片段、ZipVoice distill int8、4步、speed=1.0。仅将推理线程设为1并常驻进程，不用通用系统TTS冒充该音色。

## 等待、播放与取消

前端创建任务，轮询分句结果，首句就绪即播放。首段最多36字，后续段最多80字；生成后续句与播放已完成句可以重叠，但CPU合成仍慢，不是实时语音。相同模型、参考和文本命中本地WAV缓存。

本机实测：同一约10秒样例从4线程275秒降至1线程95秒（不含加载）；19字新句生成37.66秒，相同句缓存任务约0.12秒就绪。这是特定机器测量，不是所有回答的保证。

取消立即停止网页播放并跳过后续分句；底层正在计算的一句不会强杀，会完成并缓存。新任务可能要等待这一句完成。最多两个未完成任务；文本1—3000字、最多80段。任务记录只在内存，保留最多32个；音频缓存保留磁盘。

## 配置与接口

- `prototype/config.js` 的 `VOICE_SERVICE` 默认 `http://127.0.0.1:8766`。
- `SHIN_VOICE_ASSETS`：资产目录；`SHIN_VOICE_CACHE`：缓存目录。
- `SHIN_VOICE_THREADS`：1—8，默认1；改动后重启服务。
- `SHIN_VOICE_ORIGINS`：额外允许的网页Origin，逗号分隔；默认只允许本地网页与file页面。
- `GET /health`：模型就绪状态。
- `POST /jobs`：JSON `{"text":"工作记忆是什么？"}`，返回任务ID。
- `GET /jobs/<id>`：状态及已完成分句；`DELETE /jobs/<id>`：取消。
- `GET /audio/<sha256>.wav`：本机生成音频。

服务只绑定127.0.0.1，不上传参考音频、不记录朗读文本。生成音频可能含有回答中的信息；缓存默认在 `work/voice/edit/cache`，没有自动容量回收，需要时先停止服务再手动清理。日志在 `work/voice/edit/logs`。

## GitHub提交边界

GitHub Pages只能托管前端，不能运行此Python推理进程。当前是本机演示方案，不代表线上语音已部署。原片、参考、下载台词、模型和缓存均不应直接公开提交；公开展示前还需确认角色素材及声音使用授权。课程模型的请求与日志和本地语音是两套独立流程。
