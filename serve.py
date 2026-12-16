# 耐用静态服务器：替代裸 `python -m http.server`
# - ThreadingHTTPServer：单个慢请求/长连接（6MB BGM）不再阻塞其它模块请求（修 localhost 卡开始界面）
# - 吞掉客户端中途断连（刷新/跳页取消 MP3 下载触发的 WinError 10053），避免 traceback 拖垮进程
# - 双栈绑定：一个 socket 同时收 IPv4/IPv6，localhost 与 127.0.0.1 都通；本机无 IPv6 时回退 IPv4
# - allow_reuse_address：重启时端口处于 TIME_WAIT 也能立刻绑定
import sys
import socket
import http.server
import socketserver


class Handler(http.server.SimpleHTTPRequestHandler):
    def handle_one_request(self):
        try:
            super().handle_one_request()
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            # 浏览器主动掐断（常见于取消大文件下载），属正常情况，安静结束本连接
            self.close_connection = True


class _ThreadingMixin(socketserver.ThreadingMixIn):
    daemon_threads = True
    allow_reuse_address = True


class DualStackServer(_ThreadingMixin, http.server.HTTPServer):
    # AF_INET6 + 关闭 V6ONLY → 双栈，IPv4 以 ::ffff:127.0.0.1 映射接入
    address_family = socket.AF_INET6

    def server_bind(self):
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        except (OSError, AttributeError):
            pass
        super().server_bind()


class IPv4Server(_ThreadingMixin, http.server.HTTPServer):
    address_family = socket.AF_INET


def make_server(port):
    try:
        return DualStackServer(('', port), Handler)
    except OSError:
        return IPv4Server(('0.0.0.0', port), Handler)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    httpd = make_server(port)
    print(f'serving on http://localhost:{port}  (Ctrl+C 停止)')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nstopped')
