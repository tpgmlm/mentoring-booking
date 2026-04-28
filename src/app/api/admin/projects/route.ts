import { NextResponse } from "next/server"
export async function GET() { return NextResponse.json({ projects: [] }) }
export async function POST() { return NextResponse.json({ error: "Not found" }, { status: 404 }) }
