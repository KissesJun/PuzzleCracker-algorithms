"""Check the static build offline. Publish only to a named existing Free site."""

import argparse
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import time
from contextlib import nullcontext
from http.client import HTTPSConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from uuid import UUID

from bundle import ROOT, stage

ARM = "management.azure.com"
API = "?api-version=2025-03-01"


def host_name(value):
    host = value.lower().removeprefix("https://").removesuffix("/")
    if not re.fullmatch(r"(?:[a-z0-9-]+\.)+azurestatic(?:apps|websites)\.net", host):
        raise ValueError("请输入 Azure Static Web Apps 的默认域名")
    return host


def arm_request(path, access_token, method="GET"):
    # Pin the host and never follow redirects when sending a bearer token.
    if not path.startswith("/subscriptions"):
        raise SystemExit("Azure 管理路径无效")
    conn = HTTPSConnection(ARM, timeout=30)
    try:
        conn.request(method, path, headers={"Authorization": "Bearer " + access_token})
        res = conn.getresponse()
        if res.status != 200:
            raise SystemExit(f"Azure 管理请求失败（HTTP {res.status}），请检查登录和站点权限")
        return json.loads(res.read())
    finally:
        conn.close()


def resources(path, token):
    while path:
        page = arm_request(path, token)
        yield from page["value"]
        path = page.get("nextLink", "")
        if path:
            url = urlsplit(path)
            if url.scheme != "https" or url.netloc != ARM:
                raise SystemExit("无法核实 Azure 分页地址")
            path = url.path + "?" + url.query


def find_site(args, token):
    if args.subscription:
        subscriptions = [args.subscription]
    else:
        subscriptions = [
            UUID(item["subscriptionId"])
            for item in resources("/subscriptions?api-version=2022-12-01", token)
            if item["state"] == "Enabled"
        ]
    matches = []
    for sub in subscriptions:
        prefix = f"/subscriptions/{sub}"
        if args.app and args.subscription:
            path = f"{prefix}/resourceGroups/{args.group}/providers/Microsoft.Web/staticSites/{args.app}"
            matches.append(path)
            continue
        for item in resources(prefix + "/providers/Microsoft.Web/staticSites" + API, token):
            if args.host:
                match = item["properties"]["defaultHostname"].lower() == args.host
            else:
                match = (
                    item["name"].lower() == args.app.lower()
                    and item["id"].split("/")[4].lower() == args.group.lower()
                )
            if match:
                matches.append(item["id"])
    if len(matches) != 1:
        raise SystemExit("没有找到唯一目标，请核实站点、登录目录或用 --subscription 指定订阅")
    (path,) = matches
    site = arm_request(path + API, token)
    host = host_name(site["properties"]["defaultHostname"])
    if (
        site["id"].lower() != path.lower()
        or site["type"].lower() != "microsoft.web/staticsites"
        or args.host
        and args.host != host
    ):
        raise SystemExit("站点信息不一致，已终止")
    if site["sku"]["name"].lower() != "free" or site["sku"].get("tier", "Free").lower() != "free":
        raise SystemExit("仅允许发布到 Free 计划，未改动当前站点")
    return path, host


def subscription_directory(subscription):
    """Read the ARM sign-in challenge for a known subscription, without a token."""
    conn = HTTPSConnection(ARM, timeout=20)
    try:
        conn.request("GET", f"/subscriptions/{subscription}?api-version=2022-12-01")
        response = conn.getresponse()
        challenge = response.getheader("WWW-Authenticate", "")
        directory = re.search(
            r"login\.(?:windows\.net|microsoftonline\.com)/([0-9a-f-]{36})",
            challenge,
            re.IGNORECASE,
        )
        if response.status == 401 and directory:
            return UUID(directory.group(1))
    finally:
        conn.close()


def authorize(args):
    try:
        from azure.identity import AzureCliCredential, InteractiveBrowserCredential
    except ImportError:
        raise SystemExit(
            "发布需要 azure-identity，请安装 deploy/requirements.txt 中的依赖"
        ) from None
    logging.disable(logging.CRITICAL)
    directory = args.tenant
    if not directory and args.subscription and args.auth == "browser":
        directory = subscription_directory(args.subscription)
    tenant = {"tenant_id": str(directory)} if directory else {}
    if args.auth == "cli":
        credential = AzureCliCredential(**tenant)
    else:
        print("请在微软登录窗口完成授权。", flush=True)
        credential = InteractiveBrowserCredential(authority="login.microsoftonline.com", **tenant)
    with nullcontext(credential) if args.auth == "cli" else credential:
        try:
            token = credential.get_token(f"https://{ARM}/.default").token
        except Exception:  # noqa: BLE001 - never echo authentication errors containing tokens
            raise SystemExit("Azure 登录未完成，请检查目录、账号权限或网络") from None
        path, host = find_site(args, token)
        print(f"已核验 Azure Free 站点 https://{host}/", flush=True)
        secret = arm_request(path + "/listSecrets" + API, token, "POST")["properties"]["apiKey"]
        if not isinstance(secret, str) or not secret.strip():
            raise SystemExit("目标站点不支持令牌发布或没有读取权限")
        return host, secret


def deploy(swa, directory, secret):
    # No project-level dotenv, CLI config or inherited API path in the staging directory.
    env = {
        key: val
        for key, val in os.environ.items()
        if not key.upper().startswith(("SWA_", "AZURE_", "DEBUG", "NODE_OPTIONS", "NODE_DEBUG"))
    }
    env["SWA_CLI_DEPLOYMENT_TOKEN"] = secret
    print("正在向该站点的生产环境发布静态文件…", flush=True)
    run = subprocess.run(
        [
            swa,
            "deploy",
            "./site",
            "--env",
            "production",
            "--swa-config-location",
            "./site",
            "--no-use-keychain",
        ],
        check=False,
        cwd=directory,
        env=env,
        stdin=subprocess.DEVNULL,
        timeout=900,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if run.returncode:
        raise SystemExit(
            f"SWA CLI 返回 {run.returncode}，请核实部署令牌策略、网络、配额及 CLI 版本"
        )


def verify(host, site):
    for retry in range(6):
        if retry:
            time.sleep(5)
        conn = HTTPSConnection(host, timeout=15)
        try:
            for path in (
                "index.html",
                "engine.js",
                "worker.js",
                "solver.json",
                "service-worker.js",
            ):
                conn.request("GET", f"/{path}?v={time.time_ns()}")
                res = conn.getresponse()
                if res.status != 200 or res.read() != (site / path).read_bytes():
                    break
            else:
                print(f"线上首页与计算模块已核对 https://{host}/")
                return
        except OSError:
            continue
        finally:
            conn.close()
    raise SystemExit("已提交部署，但暂未验证到新版本。请在门户查看状态后再核对页面。")


def main():
    parser = argparse.ArgumentParser(description="默认只在本机检查公开静态文件", allow_abbrev=False)
    parser.add_argument("--dist", type=Path, default=ROOT / "dist")
    parser.add_argument("--publish", action="store_true", help="替换指定免费站点的生产内容")
    parser.add_argument("--auth", choices=["browser", "cli"], default="browser")
    parser.add_argument("--host", type=host_name, help="目标站点的 Azure 默认域名")
    parser.add_argument("--group", help="目标资源组")
    parser.add_argument("--app", help="目标静态站名称")
    parser.add_argument("--subscription", type=UUID, help="可选的订阅 ID")
    parser.add_argument("--tenant", type=UUID, help="可选的 Microsoft Entra 目录 ID")
    args = parser.parse_args()
    if args.publish:
        if args.host and (args.app or args.group):
            parser.error("--host 和 --app/--group 只能使用一组")
        if not args.host and not (args.app and args.group):
            parser.error("发布需要 --host 或 --app 与 --group")
        if not args.host and not all(
            re.fullmatch(r"[\w.-]+", x) and x not in {".", ".."} for x in (args.app, args.group)
        ):
            parser.error("请改用 --host 指定默认域名")
    with TemporaryDirectory(prefix="puzzle-public-") as temp:
        site = Path(temp) / "site"
        stage(args.dist, site)
        if not args.publish:
            print("本机预检完成，未登录、未发布。")
            return
        swa = shutil.which("swa.cmd" if os.name == "nt" else "swa")
        if not swa:
            raise SystemExit("请先安装 Azure Static Web Apps CLI 并加入 PATH")
        host, secret = authorize(args)
        deploy(str(Path(swa).resolve()), temp, secret)
        verify(host, site)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("操作已取消")
    except Exception as exc:  # noqa: BLE001 - sanitize all third-party diagnostics
        # No raw exception text from the identity SDK, subprocess or ARM responses.
        sys.exit(f"无法完成发布（{type(exc).__name__}），请检查构建文件、站点权限和网络")
