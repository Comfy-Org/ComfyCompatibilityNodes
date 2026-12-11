// Derived from ComfyUI.mxToolkit v.0.9.9 Seed and v.0.9.7 Stop - Max Smirnov 2024 (GPL-3.0)
import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";

class MXSeed {
    constructor(node) {

        this.node = node;
        this.node.properties = { seed:0, min:0, max:4294967296, autorunQueue: true, interruptQueue: true };
        this.node.size = [210,LiteGraph.NODE_SLOT_HEIGHT*3.4];
        this.node.widgets[0].hidden = true;
        this.node.widgets[0].type = "hidden";

        this.seedWidget = this.node.widgets[0];
        this.node.addTitleButton({ name: "mxSeed", text: "▶", label: "New seed", iconClass: "icon-[lucide--shuffle]" });

        const fontsize = LiteGraph.NODE_TEXT_SIZE;

        this.node.onAdded = function ()
        {
            this.outputs[0].name = this.outputs[0].localized_name = "";
            this.widgets_start_y = 0;
            this.resizable = false;
            this.lastprocessed = null;
            this.configured = false;
            this.history=[this.properties.seed];
        };

        this.node.onConfigure = function ()
        {
            this.history=[this.properties.seed];
            this.configured = true;
        }

        const onTitleButtonClick = this.node.onTitleButtonClick;
        this.node.onTitleButtonClick = function(button, canvas)
        {
            onTitleButtonClick?.apply(this, arguments);
            if (button.name !== "mxSeed") return;
            this.updateThisNodeGraph?.();
            this.processSeed();
        }

        this.node.onMouseDown = function(e, pos, canvas)
        {
            if (this.flags.collapsed || ( e.canvasY-this.pos[1] < 0 )) return false;
            if ((e.canvasX-this.pos[0]) < LiteGraph.NODE_TITLE_HEIGHT) return false;

            this.updateThisNodeGraph?.();
            this.onTmpMouseUp(e, pos, canvas);
            return true;
        }

        this.node.onTmpMouseUp = function(e, pos, canvas)
        {
            let ps = Math.floor((e.canvasY-this.pos[1]-(LiteGraph.NODE_SLOT_HEIGHT-fontsize)/2)/LiteGraph.NODE_SLOT_HEIGHT);
            if (ps > 0 && ps < this.history.length)
            {
                this.history.unshift(this.history[ps]);
                this.history.splice(ps+1,1);
                this.lastprocessed = null;
                this.processSeed();
            }
            else if (ps === 0)
            {
                if (this.configured) this.lastprocessed = this.history[0];
                canvas.prompt("Seed", this.properties.seed, function(v) {if (!isNaN(Number(v))) this.processSeed(Number(v));}.bind(this), e);
            }
        }

        this.node.onPropertyChanged = function ()
        {
            if ( this.properties.min < 0 ) this.properties.min = 0;
            if ( this.properties.max > 4294967296 ) this.properties.max = 4294967296;
            if ( this.properties.max < this.properties.min ) this.properties.max = this.properties.min + 1;
            this.randomRange = this.properties.max - this.properties.min;

            if (!this.configured) return;
            if (this.properties.seed !== this.lastprocessed) this.processSeed(this.properties.seed);
        }


        this.node.processSeed = function(s)
        {
            let newSeed;
            if (s === undefined)
            {
                do { newSeed = Math.round( Math.random() * (this.properties.max - this.properties.min) + this.properties.min ) } while (newSeed === this.lastprocessed);
            } else newSeed = s;
            if (this.lastprocessed === null && this.configured ) newSeed = this.history[0];
            if (newSeed !== this.history[0])
            {
                this.history.unshift(newSeed);
                if (this.history.length === 2 && this.lastprocessed === null && !this.configured) { this.history.splice(1); this.configured = true; }
                if (this.history.length > 3) { this.history.splice(3) }
            }

            this.lastprocessed = newSeed;
            this.properties.seed = newSeed;
            this.widgets[0].value = newSeed;

            if (this.properties.interruptQueue) api.interrupt();
            if (this.properties.autorunQueue) app.queuePrompt(0);
        }

        this.node.onDrawForeground = function(ctx)
        {
            if (!this.flags.collapsed)
            {
                ctx.fillStyle="rgba(20,20,20,0.5)";
                ctx.beginPath();
                ctx.roundRect( 20, 5, this.size[0]-40, fontsize+6, 6);
                ctx.fill();

                ctx.strokeStyle=LiteGraph.NODE_TEXT_COLOR;
                ctx.beginPath();
                ctx.roundRect( 20, 5, this.size[0]-40, fontsize+6, 6);
                ctx.stroke();

                ctx.fillStyle=LiteGraph.NODE_SELECTED_TITLE_COLOR;
                ctx.font = (fontsize) + "px Arial";
                ctx.textAlign = "center";
                ctx.fillStyle=LiteGraph.NODE_TEXT_COLOR;
                for (let i=0; i<this.history.length; i++) ctx.fillText(this.history[i], this.size[0]/2, LiteGraph.NODE_SLOT_HEIGHT*(i+1));
            }
        }

        this.node.computeSize = function()
        {
            return [210,LiteGraph.NODE_SLOT_HEIGHT*3.4];
        }
    }
}

class MXStop
{
    constructor(node)
    {
        this.node = node;
        this.node.properties = this.node.properties || {};
        this.node.addTitleButton({ name: "mxStop", text: "▶", label: "Queue prompt", iconClass: "icon-[lucide--play]" });

        this.node.onGraphConfigured = function ()
        {
            this.configured = true;
        }

        this.node.onConnectionsChange = function (type, index, connected, link_info)
        {
            if (link_info)
            {
                if (connected)
                {
                    if (type === LiteGraph.INPUT)
                    {
                        const cnode = app.graph.getNodeById(link_info.origin_id);
                        const ctype = cnode.outputs[link_info.origin_slot].type;
                        const color = LGraphCanvas.link_type_colors[ctype];
                        this.outputs[0].type = ctype;
                        this.outputs[0].name = ctype;
                        this.inputs[0].type = ctype;
                        if (link_info.id) { app.graph.links[link_info.id].color = color; }
                        if (this.outputs[0].links !== null)
                            for (let i = this.outputs[0].links.length; i > 0; i--)
                            {
                                const tlinkId = this.outputs[0].links[i-1];
                                const tlink = app.graph.links[tlinkId];
                                if (this.configured) if ( ctype !== tlink.type ) app.graph.getNodeById(tlink.target_id).disconnectInput(tlink.target_slot);
                            }
                    }
                    if (type === LiteGraph.OUTPUT && this.inputs[0].link === null)
                    {
                        this.inputs[0].type = link_info.type;
                        this.outputs[0].type = link_info.type;
                        this.outputs[0].name = link_info.type;
                    }
                }
                else if ((( type === LiteGraph.INPUT ) && ( this.outputs[0].links === null || this.outputs[0].links.length === 0 )) || (( type === LiteGraph.OUTPUT) && ( this.inputs[0].link === null ))) this.onAdded();
            }
            this.computeSize();
        };

        this.node.onAdded = function ()
        {
            this.inputs[0].type = "*";
            this.outputs[0].name = "";
            this.outputs[0].type = "*";
        };

        const onTitleButtonClick = this.node.onTitleButtonClick;
        this.node.onTitleButtonClick = function(button, canvas)
        {
            onTitleButtonClick?.apply(this, arguments);
            if (button.name !== "mxStop") return;
            this.updateThisNodeGraph?.();
            app.queuePrompt(0);
        }

        this.node.onDrawForeground = function(ctx)
        {
            this.configured = true;
            if (this.size[1] > LiteGraph.NODE_SLOT_HEIGHT*1.3) this.size[1] = LiteGraph.NODE_SLOT_HEIGHT*1.3;
        }

        this.node.computeSize = function()
        {
            return [ (this.properties.showOutputText && this.outputs && this.outputs.length) ? LiteGraph.NODE_TEXT_SIZE * (this.outputs[0].name.length+5) * 0.6 + 140 : 140, LiteGraph.NODE_SLOT_HEIGHT*1.3 ];
        }
    }
}

const COMPAT_NODES = { "mxSeed (Compat)": MXSeed, "mxStop (Compat)": MXStop };

app.registerExtension(
{
    name: "ComfyCompatibilityNodes.comfyui-mxtoolkit",
    async beforeRegisterNodeDef(nodeType, nodeData, _app)
    {
        const Control = COMPAT_NODES[nodeData.name];
        if (!Control) return;
        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function ()
        {
            if (onNodeCreated) onNodeCreated.apply(this, []);
            this.mxControl = new Control(this);
        }
    }
});
