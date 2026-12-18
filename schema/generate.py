from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_DIR = ROOT / "schema"
PY_OUT = ROOT / "services" / "seating_core" / "seating_core" / "generated_models.py"
TS_OUT = ROOT / "web" / "src" / "generated" / "types.ts"


def _py_type(prop: Dict[str, Any], defs: Dict[str, Any]) -> str:
    if "$ref" in prop:
        return prop["$ref"].split("/")[-1]
    if "enum" in prop:
        vals = ", ".join(repr(v) for v in prop["enum"])
        return f"Literal[{vals}]"
    t = prop.get("type")
    if isinstance(t, list):
        non_null = [x for x in t if x != "null"]
        inner = _py_type({**prop, "type": non_null[0] if non_null else "object"}, defs)
        if "null" in t:
            return f"Optional[{inner}]"
        return inner
    if t == "string":
        return "str"
    if t == "integer":
        return "int"
    if t == "number":
        return "float"
    if t == "boolean":
        return "bool"
    if t == "array":
        item_t = _py_type(prop.get("items", {}), defs)
        return f"List[{item_t}]"
    if t == "object":
        add = prop.get("additionalProperties")
        if isinstance(add, dict):
            return f"Dict[str, {_py_type(add, defs)}]"
        return "Dict[str, Any]"
    return "Any"


def _py_default(prop: Dict[str, Any], is_req: bool) -> str:
    if "default" in prop:
        d = prop["default"]
        return f" = {repr(d)}"
    if not is_req:
        t = prop.get("type")
        if t == "array":
            return " = Field(default_factory=list)"
        if t == "object":
            return " = Field(default_factory=dict)"
        return " = None"
    return ""


def _emit_py_model(name: str, obj: Dict[str, Any], defs: Dict[str, Any]) -> List[str]:
    lines = [f"class {name}(BaseModel):"]
    props = obj.get("properties", {})
    req = set(obj.get("required", []))
    if not props:
        lines.append("    pass")
        return lines
    for pname, pdef in props.items():
        is_req = pname in req and "default" not in pdef
        pt = _py_type(pdef, defs)
        if not is_req and not pt.startswith("Optional[") and "default" not in pdef and pdef.get("type") not in ("array", "object"):
            pt = f"Optional[{pt}]"
        default_expr = _py_default(pdef, is_req)
        lines.append(f"    {pname}: {pt}{default_expr}")
    return lines


def generate_python(problem_schema: Dict[str, Any], plan_schema: Dict[str, Any]) -> str:
    lines: List[str] = [
        "# AUTO-GENERATED from /schema/*.schema.json via schema/generate.py — DO NOT EDIT MANUALLY.",
        "from __future__ import annotations",
        "",
        "from typing import Any, Dict, List, Literal, Optional",
        "from pydantic import BaseModel, Field",
        "",
    ]
    for schema in (problem_schema, plan_schema):
        defs = schema.get("$defs", {})
        for dname, ddef in defs.items():
            lines.extend(_emit_py_model(dname, ddef, defs))
            lines.append("")
        lines.extend(_emit_py_model(schema["title"], schema, defs))
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def _ts_type(prop: Dict[str, Any]) -> str:
    if "$ref" in prop:
        return prop["$ref"].split("/")[-1]
    if "enum" in prop:
        return " | ".join(json.dumps(v) for v in prop["enum"])
    t = prop.get("type")
    if isinstance(t, list):
        return " | ".join("null" if x == "null" else _ts_type({**prop, "type": x}) for x in t)
    if t == "string":
        return "string"
    if t in ("integer", "number"):
        return "number"
    if t == "boolean":
        return "boolean"
    if t == "array":
        return f"Array<{_ts_type(prop.get('items', {}))}>"
    if t == "object":
        add = prop.get("additionalProperties")
        if isinstance(add, dict):
            return f"Record<string, {_ts_type(add)}>"
        return "Record<string, unknown>"
    return "unknown"


def _emit_ts_interface(name: str, obj: Dict[str, Any]) -> List[str]:
    lines = [f"export interface {name} {{"]
    props = obj.get("properties", {})
    req = set(obj.get("required", []))
    for pname, pdef in props.items():
        opt = "" if pname in req else "?"
        lines.append(f"  {pname}{opt}: {_ts_type(pdef)};")
    lines.append("}")
    return lines


def generate_ts(problem_schema: Dict[str, Any], plan_schema: Dict[str, Any]) -> str:
    lines: List[str] = [
        "// AUTO-GENERATED from /schema/*.schema.json via schema/generate.py — DO NOT EDIT MANUALLY.",
        "",
    ]
    for schema in (problem_schema, plan_schema):
        for dname, ddef in schema.get("$defs", {}).items():
            lines.extend(_emit_ts_interface(dname, ddef))
            lines.append("")
        lines.extend(_emit_ts_interface(schema["title"], schema))
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Pydantic & TypeScript types from /schema JSON Schemas")
    parser.add_argument("--check", action="store_true", help="Verify generated files match schemas without modifying")
    args = parser.parse_args()

    problem_schema = json.loads((SCHEMA_DIR / "problem.schema.json").read_text(encoding="utf-8"))
    plan_schema = json.loads((SCHEMA_DIR / "plan.schema.json").read_text(encoding="utf-8"))

    py_code = generate_python(problem_schema, plan_schema)
    ts_code = generate_ts(problem_schema, plan_schema)

    if args.check:
        if not PY_OUT.exists() or PY_OUT.read_text(encoding="utf-8") != py_code:
            print(f"OUT OF SYNC: {PY_OUT}", file=sys.stderr)
            return 1
        if not TS_OUT.exists() or TS_OUT.read_text(encoding="utf-8") != ts_code:
            print(f"OUT OF SYNC: {TS_OUT}", file=sys.stderr)
            return 1
        print("Schema codegen is up to date.")
        return 0

    PY_OUT.parent.mkdir(parents=True, exist_ok=True)
    TS_OUT.parent.mkdir(parents=True, exist_ok=True)
    PY_OUT.write_text(py_code, encoding="utf-8")
    TS_OUT.write_text(ts_code, encoding="utf-8")
    print(f"Generated {PY_OUT} and {TS_OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
