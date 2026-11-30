"""Find a callable registered kind or cinematic template without loading its source."""
import argparse
import json

from ..paths import ASSETS


def search(query,limit=3):
    query=query.casefold()
    hits=[]
    with (ASSETS/"index.jsonl").open() as records:
        for line in records:
            row=json.loads(line)
            haystack=" ".join(row[k] for k in ("name","purpose","category")).casefold()
            if query in haystack:
                hits.append(row)
    return sorted(hits,key=lambda r:r["name"].casefold()!=query)[:limit]


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("query")
    for r in search(parser.parse_args().query):
        print(json.dumps(r,ensure_ascii=False))
