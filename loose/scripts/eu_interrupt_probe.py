"""Drive Easy-Use's wait_for_chooser with stubbed ComfyUI modules: interrupt while waiting."""
import importlib.util, sys, threading, time, types

chooser_path = sys.argv[1]

class InterruptProcessingException(Exception):
    pass

state = {"interrupted": False}
mm = types.SimpleNamespace(
    InterruptProcessingException=InterruptProcessingException,
    processing_interrupted=lambda: state["interrupted"],
)
def throw_if():
    if state["interrupted"]:
        state["interrupted"] = False
        raise InterruptProcessingException()
mm.throw_exception_if_processing_interrupted = throw_if

class FakeImages:
    shape = (2,)
    def __getitem__(self, key):
        return "img"

sys.modules["server"] = types.SimpleNamespace(PromptServer=types.SimpleNamespace(instance=types.SimpleNamespace(send_sync=lambda *a, **k: None, routes=types.SimpleNamespace(post=lambda *a, **k: (lambda f: f), get=lambda *a, **k: (lambda f: f)))))
sys.modules["aiohttp"] = types.SimpleNamespace(web=types.SimpleNamespace())
sys.modules["torch"] = types.SimpleNamespace(cat=lambda xs, dim=0: xs)
sys.modules["comfy"] = types.SimpleNamespace(model_management=mm)
sys.modules["comfy.model_management"] = mm
sys.modules["comfy_execution"] = types.ModuleType("comfy_execution")
sys.modules["comfy_execution.graph"] = types.SimpleNamespace(ExecutionBlocker=lambda v: ("blocked", v))

spec = importlib.util.spec_from_file_location("chooser", chooser_path)
chooser = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chooser)

result = {}
def run():
    try:
        result["value"] = chooser.wait_for_chooser("7", FakeImages(), "Always Pause", period=0.01)
    except InterruptProcessingException:
        result["value"] = "InterruptProcessingException"

t = threading.Thread(target=run, daemon=True)
t.start()
time.sleep(0.2)
state["interrupted"] = True
t.join(2)
print("finished:", not t.is_alive(), "result:", result.get("value"), "flag cleared:", not state["interrupted"])
