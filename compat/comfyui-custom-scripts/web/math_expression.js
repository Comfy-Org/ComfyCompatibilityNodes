import { app } from "../../../../scripts/app.js";

app.registerExtension({
	name: "ComfyCompatibilityNodes.comfyui-custom-scripts.MathExpression",
	beforeRegisterNodeDef(nodeType) {
		if (nodeType.comfyClass === "MathExpression|pysssss (Compat)") {
			const RESULT = Symbol();

			const onNodeCreated = nodeType.prototype.onNodeCreated;
			nodeType.prototype.onNodeCreated = function() {
				onNodeCreated?.apply(this, arguments);
				for(const input of this.inputs) {
					input.type = "INT,FLOAT,IMAGE,LATENT";
				}

				this[RESULT] = document.createElement("div");
				this[RESULT].style.cssText = "font:bold 12px sans-serif;color:dodgerblue;text-align:right;line-height:16px;padding:0 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
				const widget = this.addDOMWidget("result", "pysssss.math_result", this[RESULT], {
					serialize: false,
					hideOnZoom: false,
					getMinHeight: () => 16,
				});
				widget.serialize = false;
			};

			const onExecuted = nodeType.prototype.onExecuted;
			nodeType.prototype.onExecuted = function (message) {
				onExecuted?.apply(this, arguments);
				this[RESULT].textContent = message.value[0] + "";
			};
		}
	},
});
