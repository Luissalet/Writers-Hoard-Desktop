# XLSX column widths

Revision 3 of task 2316 preserves explicit positive widths on workbook import
and export through the normal table view and the existing `wh_table_import_xlsx`,
`wh_table_get` and `wh_table_export_xlsx` tools. It includes column ranges, empty
columns with widths, and worksheets without cells. Missing widths remain absent
in the exported file. Renaming or changing another column property preserves an
imported width outside the editor's usual range.

Conversion follows the documented OOXML formula with a maximum digit width of
7 pixels, the Calibri 11 basis at 96 dpi. Writer does not import workbook fonts.
Widths and their rounding therefore follow that basis rather than promising
identical typography with every font. Other formatting and merged cells remain
outside this increment. Primary references are Microsoft's [Column documentation](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.spreadsheet.column?view=openxml-3.0.1)
and [MS-OI29500](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-oi29500/727f4736-6cba-40e3-b4d3-ce319885780e).
