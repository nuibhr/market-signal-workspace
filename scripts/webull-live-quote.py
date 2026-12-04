"""Read-only Production Webull OpenAPI snapshot adapter for US stocks."""
import json
import logging
import math
import os
import re
import sys
import warnings
from datetime import datetime, timezone

warnings.filterwarnings("ignore", message="urllib3 v2 only supports OpenSSL")
logging.disable(logging.CRITICAL)

PROD_HOSTS = {
    "us": "api.webull.com",
    "th": "api.webull.co.th",
}


def emit(payload):
    print(json.dumps(payload, allow_nan=False), flush=True)


def numeric(value):
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (TypeError, ValueError, OverflowError):
        return None


def utc_iso(value):
    if value is None:
        return None
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return None
        for pattern in ("%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d %H:%M:%S%z"):
            try:
                return datetime.strptime(s, pattern).astimezone(timezone.utc).isoformat()
            except ValueError:
                pass
        if s.endswith("Z"):
            try:
                return datetime.strptime(s, "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc).isoformat()
            except ValueError:
                try:
                    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).isoformat()
                except ValueError:
                    return None
    num = numeric(value)
    if num and num > 1_000_000_000_000:
        return datetime.fromtimestamp(num / 1000, tz=timezone.utc).isoformat()
    if num and num > 1_000_000_000:
        return datetime.fromtimestamp(num, tz=timezone.utc).isoformat()
    return None


def main():
    region = os.environ.get("WEBULL_REGION_ID", "us")
    environment = os.environ.get("WEBULL_ENVIRONMENT", "sandbox")
    if environment != "prod" or region not in PROD_HOSTS:
        emit({"ok": False, "code": "PROD_REQUIRED"})
        return
    if not os.environ.get("WEBULL_APP_KEY") or not os.environ.get("WEBULL_APP_SECRET"):
        emit({"ok": False, "code": "NOT_CONFIGURED"})
        return

    raw_args = sys.argv[1:]
    symbols = [
        s.strip().upper()
        for s in raw_args
        if isinstance(s, str) and re.fullmatch(r"[A-Z][A-Z0-9.-]{0,11}", s.strip().upper())
    ]
    symbols = list(dict.fromkeys(symbols))[:50]
    if not symbols:
        emit({"ok": False, "code": "INVALID_SYMBOLS"})
        return

    try:
        from webull.core.client import ApiClient
        from webull.core.http.initializer.config.config_operation import ConfigOperation
        from webull.core.http.initializer.token.token_manager import TokenManager
        from webull.core.retry.retry_policy import NO_RETRY_POLICY
        from webull.data.common.category import Category
        from webull.data.data_client import DataClient

        client = ApiClient(
            os.environ["WEBULL_APP_KEY"],
            os.environ["WEBULL_APP_SECRET"],
            region,
            connect_timeout=4,
            timeout=8,
        )
        client.add_endpoint(region, PROD_HOSTS[region])
        client._retry_policy = NO_RETRY_POLICY
        client.set_stream_logger(logging.CRITICAL, stream=sys.stderr)

        cfg = ConfigOperation(client).get_config()
        if cfg.status_code == 401:
            emit({"ok": False, "code": "UNAUTHORIZED"})
            return
        if cfg.status_code != 200:
            emit({"ok": False, "code": "AUTH_UNAVAILABLE", "httpStatus": cfg.status_code})
            return
        if isinstance(cfg.json(), dict) and cfg.json().get("token_check_enabled") is True:
            tm = TokenManager(client.get_token_dir())
            local = tm.load_token_from_local()
            if not local or not local.token or local.status != "NORMAL":
                emit({"ok": False, "code": "MOBILE_APPROVAL_REQUIRED"})
                return
            client.set_token(local.token)

        data = DataClient(client)
        response = data.market_data.get_snapshot(symbols, Category.US_STOCK.name)
        if response.status_code != 200:
            emit({"ok": False, "code": "SNAPSHOT_UNAVAILABLE", "httpStatus": response.status_code})
            return

        payload = response.json()
        rows = payload if isinstance(payload, list) else []
        quotes = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            sym = str(row.get("symbol") or "").strip().upper()
            price = numeric(row.get("price"))
            if not sym or price is None or price <= 0:
                continue
            prev_close = numeric(row.get("pre_close") or row.get("close"))
            change_pct = numeric(row.get("change_ratio"))
            if change_pct is not None:
                change_pct = round(change_pct * 100, 2) if abs(change_pct) < 1 else round(change_pct, 2)
            elif prev_close and prev_close > 0:
                change_pct = round(((price - prev_close) / prev_close) * 100, 2)
            else:
                change_pct = 0.0
            bid = numeric(row.get("bid"))
            ask = numeric(row.get("ask"))
            bid_size = numeric(row.get("bid_size"))
            ask_size = numeric(row.get("ask_size"))
            spread_pct = None
            if bid and ask and bid > 0 and ask >= bid:
                spread_pct = round(((ask - bid) / ((ask + bid) / 2)) * 100, 3)
            pe = numeric(row.get("pe_ratio"))
            pb = numeric(row.get("pb_ratio"))
            div_yield = numeric(row.get("yield"))
            eps_ttm = numeric(row.get("eps_ttm"))
            year_high = numeric(row.get("fifty_two_wk_high"))
            year_low = numeric(row.get("fifty_two_wk_low"))
            turnover = numeric(row.get("turnover"))
            trade_status = row.get("trade_status") if isinstance(row.get("trade_status"), str) else None
            quotes.append({
                "symbol": sym,
                "price": round(price, 2),
                "prevClose": round(prev_close, 2) if prev_close and prev_close > 0 else None,
                "changePercent": change_pct,
                "open": round(numeric(row.get("open")), 2) if numeric(row.get("open")) else round(price, 2),
                "high": round(max(numeric(row.get("high")) or price, price), 2),
                "low": round(min(numeric(row.get("low")) or price, price), 2),
                "volume": int(numeric(row.get("volume")) or 0),
                "bid": round(bid, 2) if bid and bid > 0 else None,
                "ask": round(ask, 2) if ask and ask > 0 else None,
                "bidSize": int(bid_size) if bid_size is not None and bid_size >= 0 else None,
                "askSize": int(ask_size) if ask_size is not None and ask_size >= 0 else None,
                "spreadPercent": spread_pct,
                "pe": round(pe, 2) if pe is not None and pe > 0 else None,
                "pb": round(pb, 2) if pb is not None and pb > 0 else None,
                "dividendPercent": round(div_yield * 100, 2) if div_yield is not None and div_yield >= 0 else None,
                "epsTtm": round(eps_ttm, 2) if eps_ttm is not None else None,
                "yearHigh": round(year_high, 2) if year_high and year_high > 0 else None,
                "yearLow": round(year_low, 2) if year_low and year_low > 0 else None,
                "turnover": round(turnover * 100, 2) if turnover is not None and turnover >= 0 else None,
                "tradeStatus": trade_status,
                "marketTimeIso": utc_iso(row.get("last_trade_time")),
            })
        emit({"ok": True, "quotes": quotes})
    except Exception:
        emit({"ok": False, "code": "UNAVAILABLE"})


if __name__ == "__main__":
    main()
