import argparse
import hashlib
import json
import os
import queue
import re
import secrets
import subprocess
import sys
import threading
import time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("SHIN_VOICE_CACHE", ROOT / "work" / "voice" / "edit" / "cache")).resolve()
ORIGINS = {"null", "http://127.0.0.1:8765", "http://localhost:8765", "http://127.0.0.1:8766", "http://localhost:8766"}
ORIGINS.update(filter(None, os.environ.get("SHIN_VOICE_ORIGINS", "").split(",")))


def split_text(text):
    parts = re.findall(r"[^。！？!?\n]+[。！？!?]?|[。！？!?]", text)
    chunks = []
    for part in parts:
        part = part.strip()
        while part:
            limit = 36 if not chunks else 80
            if len(part) <= limit:
                chunks.append(part)
                break
            boundary = max(part.rfind(mark, 8, limit + 1) for mark in ["，", ",", "；", ";", "：", ":", " "])
            boundary = boundary + 1 if boundary >= 8 else limit
            chunks.append(part[:boundary].strip())
            part = part[boundary:].strip()
    return [chunk for chunk in chunks if re.search(r"[\w\u3400-\u9fff]", chunk)]


class VoiceService:
    def __init__(self):
        CACHE.mkdir(parents=True, exist_ok=True)
        self.jobs = OrderedDict()
        self.lock = threading.Lock()
        self.pending = queue.Queue()
        self.ready = False
        self.error = None
        self.fingerprint = None
        self.process = None
        self.closed = False
        self.thread = threading.Thread(target=self.run, daemon=True)
        self.thread.start()

    def status(self):
        with self.lock:
            return {"ready": self.ready, "error": self.error, "voice": "shin-reference-v1", "steps": 4, "speed": 1.0, "local_only": True}

    def create(self, text):
        if not isinstance(text, str) or not text.strip() or len(text) > 3000:
            raise ValueError("朗读文本需为1—3000字。")
        chunks = split_text(text)
        if not chunks:
            raise ValueError("没有可以朗读的文字。")
        if len(chunks) > 80:
            raise ValueError("朗读分句过多，请缩短回答。")
        with self.lock:
            if not self.ready:
                raise RuntimeError("音色模型尚未就绪，请稍后重试。" if not self.error else "音色服务启动失败，请检查本机服务日志。")
            if sum(job["status"] in {"queued", "generating"} for job in self.jobs.values()) >= 2:
                raise OverflowError("朗读队列已满，请先取消其他朗读。")
            identifier = secrets.token_hex(16)
            job = {"id": identifier, "status": "queued", "total": len(chunks), "segments": [], "error": None, "cancelled": False, "created": time.monotonic()}
            self.jobs[identifier] = job
            while len(self.jobs) > 32:
                oldest = next((key for key, value in self.jobs.items() if value["status"] not in {"queued", "generating"}), None)
                if oldest is None:
                    break
                del self.jobs[oldest]
            self.pending.put_nowait((identifier, chunks))
            return self.snapshot_unlocked(job)

    def snapshot_unlocked(self, job):
        return {key: (list(value) if key == "segments" else value) for key, value in job.items() if key not in {"cancelled", "created"}}

    def get(self, identifier):
        with self.lock:
            job = self.jobs.get(identifier)
            return self.snapshot_unlocked(job) if job else None

    def cancel(self, identifier):
        with self.lock:
            job = self.jobs.get(identifier)
            if not job:
                return False
            job["cancelled"] = True
            if job["status"] in {"queued", "generating"}:
                job["status"] = "cancelled"
            return True

    def read_worker(self):
        while True:
            line = self.process.stdout.readline()
            if not line:
                raise RuntimeError("音色推理进程已退出。")
            try:
                message = json.loads(line)
            except ValueError:
                continue
            if message.get("type") == "fatal":
                raise RuntimeError(message.get("error", "Voice worker failed"))
            return message

    def run(self):
        try:
            self.process = subprocess.Popen([sys.executable, "-u", str(Path(__file__).with_name("worker.py"))], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8", bufsize=1, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            message = self.read_worker()
            if message.get("type") != "ready":
                raise RuntimeError("音色推理进程启动响应异常。")
            with self.lock:
                self.fingerprint = message["fingerprint"]
                self.ready = True
            print("Voice model ready; threads=" + str(message["threads"]), flush=True)
            while not self.closed:
                try:
                    identifier, chunks = self.pending.get(timeout=1)
                except queue.Empty:
                    continue
                self.generate_job(identifier, chunks)
                self.pending.task_done()
        except Exception as error:
            with self.lock:
                self.ready = False
                self.error = str(error)
                for job in self.jobs.values():
                    if job["status"] in {"queued", "generating"}:
                        job["status"] = "failed"
                        job["error"] = "本机音色推理进程不可用，请重启语音服务。"
            print("Voice service error: " + str(error), file=sys.stderr, flush=True)

    def generate_job(self, identifier, chunks):
        try:
            for index, text in enumerate(chunks):
                with self.lock:
                    job = self.jobs.get(identifier)
                    if not job:
                        return
                    if job["cancelled"] or self.closed:
                        return
                    if time.monotonic() - job["created"] > 1800:
                        raise RuntimeError("本次朗读等待时间过长，请缩短文字后重试。")
                    job["status"] = "generating"
                key = hashlib.sha256((self.fingerprint + text).encode("utf-8")).hexdigest()
                output = CACHE / (key + ".wav")
                cached = output.is_file() and output.stat().st_size > 44
                metrics = {"generation_seconds": 0}
                if not cached:
                    self.process.stdin.write(json.dumps({"id": identifier + ":" + str(index), "text": text, "output": str(output)}, ensure_ascii=False) + "\n")
                    self.process.stdin.flush()
                    metrics = self.read_worker()
                    if metrics.get("id") != identifier + ":" + str(index) or not metrics.get("ok"):
                        raise RuntimeError("本段音频生成失败，请重试。")
                with self.lock:
                    if job["cancelled"]:
                        return
                    job["segments"].append({"index": index, "url": "/audio/" + key + ".wav", "cached": cached, "generation_seconds": metrics["generation_seconds"]})
            with self.lock:
                if not job["cancelled"]:
                    job["status"] = "done"
        except Exception as error:
            with self.lock:
                job = self.jobs[identifier]
                if not job["cancelled"]:
                    job["status"] = "failed"
                    job["error"] = str(error)

    def close(self):
        self.closed = True
        if self.process:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()


class Handler(BaseHTTPRequestHandler):
    def origin_allowed(self):
        origin = self.headers.get("Origin")
        return not origin or origin in ORIGINS

    def end_headers(self):
        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def json_response(self, status, data):
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_OPTIONS(self):
        if not self.origin_allowed():
            self.json_response(403, {"error": "Origin not allowed"})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if not self.origin_allowed():
            self.json_response(403, {"error": "Origin not allowed"})
            return
        route = urlsplit(self.path).path
        if route == "/health":
            self.json_response(200, self.server.voice.status())
        elif re.fullmatch(r"/jobs/[0-9a-f]{32}", route):
            job = self.server.voice.get(route.rsplit("/", 1)[1])
            self.json_response(200 if job else 404, job or {"error": "朗读任务不存在。"})
        elif re.fullmatch(r"/audio/[0-9a-f]{64}\.wav", route):
            filename = CACHE / route.rsplit("/", 1)[1]
            if not filename.is_file():
                self.json_response(404, {"error": "音频缓存不存在。"})
                return
            payload = filename.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass
        else:
            self.json_response(404, {"error": "Not found"})

    def do_POST(self):
        if not self.origin_allowed():
            self.json_response(403, {"error": "Origin not allowed"})
            return
        if urlsplit(self.path).path != "/jobs":
            self.json_response(404, {"error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 30000:
                raise ValueError("请求过大或为空。")
            if self.headers.get_content_type() != "application/json":
                raise ValueError("请求必须使用JSON。")
            request = json.loads(self.rfile.read(length))
            if not isinstance(request, dict):
                raise ValueError("请求格式错误。")
            job = self.server.voice.create(request.get("text"))
            self.json_response(202, job)
        except (ValueError, UnicodeDecodeError) as error:
            self.json_response(400, {"error": str(error)})
        except OverflowError as error:
            self.json_response(429, {"error": str(error)})
        except RuntimeError as error:
            self.json_response(503, {"error": str(error)})

    def do_DELETE(self):
        if not self.origin_allowed():
            self.json_response(403, {"error": "Origin not allowed"})
            return
        route = urlsplit(self.path).path
        if not re.fullmatch(r"/jobs/[0-9a-f]{32}", route):
            self.json_response(404, {"error": "Not found"})
            return
        found = self.server.voice.cancel(route.rsplit("/", 1)[1])
        self.json_response(200 if found else 404, {"cancelled": found})

    def log_message(self, message, *args):
        if self.command != "GET" or not self.path.startswith("/jobs/"):
            super().log_message(message, *args)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8766)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.voice = VoiceService()
    print("Local voice service: http://127.0.0.1:" + str(args.port), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.voice.close()
        server.server_close()


if __name__ == "__main__":
    main()
