<?php

namespace App\Http\Controllers;

use App\Models\Student;

class frontendController extends Controller
{
    public function index()
    {
        $students = Student::all();
        return view('index', ['students' => $students]);
    }

    public function destroy($id)
    {
        $student = Student::findOrFail($id);
        $student->delete();

        return redirect()->back()->with('success', 'Student deleted successfully!');
    }
}
