-- pandoc filter used by docx-to-md.mjs.
--
-- Some Word documents place each figure and its caption inside a one-cell
-- table purely for layout. pandoc keeps that as an HTML <table>, and markdown
-- is not interpreted inside raw HTML, so the image would reach the page as
-- literal "![…](…)" text and the caption would never be recognised. Replace
-- such a table with its contents. Only a table with exactly one cell that
-- holds an image is touched; real data tables are left alone.
function Table(tbl)
	local rows = {}
	local function add(list)
		for _, row in ipairs(list) do
			table.insert(rows, row)
		end
	end
	add(tbl.head.rows)
	for _, body in ipairs(tbl.bodies) do
		add(body.head)
		add(body.body)
	end
	add(tbl.foot.rows)

	if #rows ~= 1 or #rows[1].cells ~= 1 then
		return nil
	end

	local contents = rows[1].cells[1].contents
	local has_image = false
	pandoc.walk_block(pandoc.Div(contents), {
		Image = function()
			has_image = true
		end,
	})
	if not has_image then
		return nil
	end
	return contents
end
