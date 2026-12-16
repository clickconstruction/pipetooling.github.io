"""Drive the real checker locally. Only the model, login and network are doubles."""
import json
from pathlib import Path
import sys
import tempfile
import shutil
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'astra'))
import rounds


def edge(op, **args):
    print(json.dumps(dict(op=op, **args)), flush=True)
    return json.loads(input())


def model(binary, folder, thread, images, evidence, pulse):
    assert len(images) == 1 and images[0].is_file()
    session = "00000000-0000-0000-0000-000000000031"
    if thread is None:
        assert not evidence["decisions"]
        return session, dict(kind="question", question="Include Alternate A?")
    assert thread == session
    assert evidence["decisions"] == [{"question": "Include Alternate A?", "answer": "Base only"}]
    return session, dict(kind="draft", assumptions="Base only", exclusions="Room 103", uncertainty="",
                         lines=[dict(name=name, count=2, page=1, source="P1 rooms 101 and 102")
                                for name in ("Lav", "WC")])


with tempfile.TemporaryDirectory() as root:
    result = rounds.run_once(edge, Path(root), None, shutil.which("pdftoppm"),
                             login=lambda _: True, model=model)
    print(json.dumps(dict(outcome=result)), flush=True)
