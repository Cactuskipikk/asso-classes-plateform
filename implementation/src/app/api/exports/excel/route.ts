import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { centerDateKey } from "@/lib/center-time";
import { buildWorkbook } from "@/lib/excel-export";
import { reportFilter } from "@/lib/reports";
import { viewedYearId } from "@/lib/school-year";
import { forbidden, notFound, requireRoles, serverError, unauthorized } from "@/lib/api-utils";

/** The raw data of the viewed year, as an Excel workbook (§4.12). */
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const searchParams = new URL(request.url).searchParams;
    const schoolYearId = await viewedYearId(searchParams);
    if (!schoolYearId) return notFound("No school year");

    const { workbook, year, part } = await buildWorkbook(schoolYearId, reportFilter(searchParams));
    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `export-${year.name}${part ? `-${part}` : ""}-${centerDateKey(new Date())}.xlsx`.replace(
      /[^\w.-]/g,
      "_"
    );

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return serverError(error);
  }
}
