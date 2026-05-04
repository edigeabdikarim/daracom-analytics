"""Парсер дневных листов Агенства Рыжих Ирина в плоский реестр транзакций.

Вход: словарь {"DD.MM.YY (с пробелами)": [[row], ...]} — данные с листа.
Выход: список строк для записи в Реестр 2026.

Колонки выходной таблицы:
  Дата (ISO), День недели, Месяц, Блок, Имя/Описание, Сумма, Канал оплаты, Мастер, Источник
"""
import json, sys
from datetime import date

NON_MASTER_B = {
    "Мастер","КЕВИН","ТИДЖИ","Елов:","Елов","Активатор","Порошок",
    "Краска","Сумма","Удержание сотрудников:","Смена администратора:",
    "Смена ассистента админа:","ИТОГО","Тотал ЗП мастерам"
}

WEEKDAYS = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"]
MONTHS = ["","янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"]


def to_num(v):
    if v is None: return 0
    s = str(v).strip().replace(" ", "").replace("\xa0","").replace(",", ".")
    if s == "" or s == "-": return 0
    try: return float(s)
    except Exception: return 0


def normalize_date(date_str):
    """'04.01.26' / '15.04.26      ' -> '2026-04-15'"""
    s = date_str.strip()
    parts = s.split(".")
    d = parts[0].lstrip("0").zfill(2)
    m = parts[1].lstrip("0").zfill(2)
    y = parts[2]
    if len(y) == 2:
        y = "20" + y
    return f"{y}-{m}-{d}"


def parse_day(date_str, rows):
    """rows = list of lists (each row = list of strings)."""
    iso = normalize_date(date_str)
    y, m, d = [int(x) for x in iso.split("-")]
    dow = WEEKDAYS[date(y, m, d).weekday()]
    month_label = f"{y}-{str(m).zfill(2)} {MONTHS[m]}"

    out = []
    for row_idx, row in enumerate(rows, start=1):
        if row_idx <= 2:
            continue  # пропускаем шапку (1 — пустая/«ч», 2 — заголовки)
        r = list(row) + [""] * (24 - len(row))
        r = [str(x).strip() for x in r[:24]]
        A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X = r

        # строка итогов: A=B=0 и в C/E большое число
        if A == "0" and B == "0" and (to_num(C) + to_num(G) + to_num(R) + to_num(T) + to_num(V)) > 1000:
            continue

        master = B if B and B not in NON_MASTER_B else ""

        def add(block, name, amount, channel="", master_val=""):
            if amount > 0 and name:
                out.append([iso, dow, month_label, block, name, amount, channel, master_val, f"{date_str.strip()}!{ '?' }{row_idx}"])

        # Мастер: выручка (C)
        if master and to_num(C) > 0:
            out.append([iso, dow, month_label, "Выручка мастера", master, to_num(C), "", master, f"{date_str.strip()}!C{row_idx}"])
        # Мастер: расходники уходовые (D)
        if master and to_num(D) > 0:
            out.append([iso, dow, month_label, "Расходник уходовый", master, to_num(D), "", master, f"{date_str.strip()}!D{row_idx}"])
        # E — игнорируем (это вычисляемое % от C)
        # Доход (F+G) — служебный список услуг дня
        if F and to_num(G) > 0 and F not in NON_MASTER_B:
            out.append([iso, dow, month_label, "Услуга (список)", F, to_num(G), "", "", f"{date_str.strip()}!F{row_idx}"])
        # Ретейл (H+I)
        if H and to_num(I) > 0:
            out.append([iso, dow, month_label, "Ретейл (продукция)", H, to_num(I), J, "", f"{date_str.strip()}!H{row_idx}"])
        # Закуп/расход (L + M или N)
        if L:
            if to_num(M) > 0:
                out.append([iso, dow, month_label, "Закуп/расход", L, to_num(M), "наличные", "", f"{date_str.strip()}!L{row_idx}"])
            if to_num(N) > 0:
                out.append([iso, dow, month_label, "Закуп/расход", L, to_num(N), "безнал", "", f"{date_str.strip()}!L{row_idx}"])
        # Скидка (O+P)
        if O and to_num(P) > 0 and O != "скидки клиентам и кэшбэк":
            out.append([iso, dow, month_label, "Скидка/кэшбэк", O, to_num(P), "", "", f"{date_str.strip()}!O{row_idx}"])
        # Терминал (Q+R)
        if Q and to_num(R) > 0:
            out.append([iso, dow, month_label, "Поступление", Q, to_num(R), "терминал", "", f"{date_str.strip()}!Q{row_idx}"])
        # QR Ирина (S+T)
        if S and to_num(T) > 0:
            out.append([iso, dow, month_label, "Поступление", S, to_num(T), "QR Ирина", "", f"{date_str.strip()}!S{row_idx}"])
        # Наличные (U+V)
        if U and to_num(V) > 0:
            out.append([iso, dow, month_label, "Поступление", U, to_num(V), "наличные", "", f"{date_str.strip()}!U{row_idx}"])
    return out


def parse_dump(dump):
    """dump = {date_str: [rows...]} -> sorted list of all transaction rows"""
    all_rows = []
    for k, rows in dump.items():
        all_rows.extend(parse_day(k, rows))
    all_rows.sort(key=lambda r: (r[0], r[8]))  # by date, then source cell
    return all_rows


if __name__ == "__main__":
    fn = sys.argv[1] if len(sys.argv) > 1 else "dump.json"
    with open(fn, "r", encoding="utf-8") as f:
        dump = json.load(f)
    rows = parse_dump(dump)
    out_fn = sys.argv[2] if len(sys.argv) > 2 else "out.json"
    with open(out_fn, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)
    print(f"Parsed {len(rows)} rows from {len(dump)} days -> {out_fn}")

    # Контрольные суммы по дням
    by_day = {}
    for r in rows:
        d = r[0]
        by_day.setdefault(d, {"in": 0, "master_rev": 0, "expense": 0, "retail": 0})
        if r[3] == "Поступление":
            by_day[d]["in"] += r[5]
        elif r[3] == "Выручка мастера":
            by_day[d]["master_rev"] += r[5]
        elif r[3] == "Закуп/расход":
            by_day[d]["expense"] += r[5]
        elif r[3] == "Ретейл (продукция)":
            by_day[d]["retail"] += r[5]
    print("\nКонтрольные суммы:")
    print(f"{'Дата':12} {'Поступления':>14} {'Выр.мастеров':>14} {'Расходы':>14} {'Ретейл':>10}")
    for d in sorted(by_day):
        x = by_day[d]
        print(f"{d:12} {x['in']:>14,.0f} {x['master_rev']:>14,.0f} {x['expense']:>14,.0f} {x['retail']:>10,.0f}")
